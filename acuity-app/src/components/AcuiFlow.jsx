import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { theme } from './ui.jsx'
import {
  DEFAULT_CONFIG, DEMO_UNITS, FLOOR_LEVELS, GROUP_STATUSES, assessUnit, clock, emptyUnitState, flowActions,
  minutesOfDay, parseHHMM, roleLabel, sanitizeFlowState, zonesFor,
} from '../lib/acuiflow.js'

export { assessUnit, DEFAULT_CONFIG, DEMO_UNITS }

/* AcuiFlow™ keeps the unit's day flowing and tells leaders how to help.
 * Three views of one shared document per hospital:
 *   staff   — the person deployed to a unit: their zone, the next groups,
 *             an anonymous floor check, and a way to ask for a hand.
 *   charge  — the charge nurse: census, admissions, the program, zones.
 *   leader  — house supervisors and BH leaders: every unit's status, the
 *             reasons, and the asks they can take.
 * Operational only; nothing here is a record. */

const TONE = {
  GREEN: { fg: '#11795a', bg: '#e3f4ec', line: '#9fd8bf', solid: '#2e9e6a' },
  YELLOW: { fg: '#8a5300', bg: '#fbf0dc', line: '#ecc983', solid: '#d99a1e' },
  RED: { fg: '#b23a2e', bg: '#fbe7e4', line: '#eab0a8', solid: '#c8372d' },
}
const STATUS_WORD = { GREEN: 'Flowing', YELLOW: 'Needs a hand soon', RED: 'Needs help now' }

/* ---------------------------------------------------------------- storage */

const memory = new Map()
function defaultStorage() {
  return {
    async get(key) {
      try {
        const v = window.localStorage.getItem(key)
        if (v != null) return v
      } catch { /* storage blocked: fall back to memory */ }
      return memory.has(key) ? memory.get(key) : null
    },
    async set(key, value) {
      memory.set(key, value)
      try { window.localStorage.setItem(key, value) } catch { /* memory only */ }
    },
  }
}

/* -------------------------------------------------------------- brand bits */

export function AcuiFlowMark({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="AcuiFlow" style={{ flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id="acuiflow-g" x1="6" y1="34" x2="42" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1295a3" /><stop offset=".55" stopColor="#1aa7a6" /><stop offset="1" stopColor="#67cfae" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="12" fill={theme.navy} />
      <path d="M8 30c5 0 6-10 11-10s6 10 11 10 6-12 11-12" fill="none" stroke="url(#acuiflow-g)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="41" cy="18" r="3.6" fill="#67cfae" stroke={theme.navy} strokeWidth="1.5" />
    </svg>
  )
}

function StatusPill({ status, big }) {
  const t = TONE[status] || TONE.GREEN
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: big ? '4px 12px' : '2px 9px', borderRadius: 999, fontSize: big ? 13 : 11.5, fontWeight: 800, letterSpacing: 0.4, color: '#fff', background: t.solid, whiteSpace: 'nowrap' }}>
      {status}
    </span>
  )
}

function Panel({ title, sub, right, children, tone }) {
  const t = tone ? TONE[tone] : null
  return (
    <section style={{ background: t ? t.bg : '#fff', border: `1px solid ${t ? t.line : theme.border}`, borderRadius: 12, padding: 16, marginBottom: 14 }}>
      {(title || right) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
          <div>
            {title && <h3 style={{ margin: 0, fontFamily: theme.display, fontSize: 16.5, color: theme.text }}>{title}</h3>}
            {sub && <div style={{ fontSize: 12, color: theme.sub, marginTop: 2 }}>{sub}</div>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

function Btn({ children, onClick, kind = 'primary', disabled, label, small }) {
  const styles = {
    primary: { background: theme.accent, color: '#fff', border: `1px solid ${theme.accent}` },
    ghost: { background: '#fff', color: theme.text, border: `1px solid ${theme.border}` },
    calm: { background: '#e3f4ec', color: '#11795a', border: '1px solid #9fd8bf' },
    tense: { background: '#fbf0dc', color: '#8a5300', border: '1px solid #ecc983' },
    escalating: { background: '#fbe7e4', color: '#b23a2e', border: '1px solid #eab0a8' },
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="btn-press"
      style={{ ...styles[kind], padding: small ? '6px 10px' : '10px 14px', minHeight: small ? 32 : 44, borderRadius: 9, fontSize: small ? 12.5 : 13.5, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.55 : 1, fontFamily: 'inherit' }}>
      {children}
    </button>
  )
}

const selectStyle = { padding: '7px 9px', borderRadius: 8, border: `1px solid ${theme.border}`, fontSize: 13, background: '#fff', color: theme.text, fontFamily: 'inherit', minHeight: 34 }

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {options.map((o) => {
        const on = o.id === value
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            style={{ padding: '5px 9px', borderRadius: 7, fontSize: 12, fontWeight: on ? 700 : 500, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? theme.accent : theme.border}`, background: on ? theme.accentSoft : '#fff', color: on ? '#0b5a54' : theme.text }}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Signals({ result }) {
  if (!result.signals.length) return <div style={{ fontSize: 13, color: TONE.GREEN.fg }}>Nothing needs a hand right now.</div>
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
      {result.signals.map((s) => (
        <li key={s.id} style={{ display: 'grid', gridTemplateColumns: '10px 1fr', gap: 9, alignItems: 'start', fontSize: 13 }}>
          <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: TONE[s.level].solid, marginTop: 4 }} />
          <span><span style={{ fontWeight: 600 }}>{s.label}</span>{s.detail && <span style={{ color: theme.sub }}> · {s.detail}</span>}</span>
        </li>
      ))}
    </ul>
  )
}

function Notice() {
  return (
    <div style={{ fontSize: 11.5, color: theme.sub, lineHeight: 1.5, borderTop: `1px solid ${theme.border}`, paddingTop: 10, marginTop: 6 }}>
      AcuiFlow is not a record. Clinical documentation stays in Epic. AcuiFlow holds unit counts, program status, zone
      assignments by role, and anonymous floor checks that expire after 4 hours. Never enter patient names, rooms or diagnoses.
    </div>
  )
}

const timeLabel = (hhmm) => clock(parseHHMM(hhmm))

/* ----------------------------------------------------------------- views */

function StaffView({ unit, us, result, config, staffLabel, act, nowMs }) {
  const [sent, setSent] = useState('')
  const nowMin = minutesOfDay(nowMs)
  const groupMin = config.programDay?.groupMinutes || 60
  const myZones = zonesFor(unit, config).filter((z) => us.zones[z] && us.zones[z].toLowerCase() === staffLabel.toLowerCase())
  const upcoming = us.groups.filter((g) => parseHHMM(g.time) + groupMin > nowMin && parseHHMM(g.time) <= nowMin + 180)
  const helpReasons = config.helpReasons || DEFAULT_CONFIG.helpReasons
  const [reason, setReason] = useState(helpReasons[0])
  const flash = (msg) => { setSent(msg); setTimeout(() => setSent(''), 4000) }

  return (
    <div>
      {result.helpOnTheWay && (
        <div role="status" style={{ background: theme.navy, color: '#fff', borderRadius: 12, padding: '14px 16px', marginBottom: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
          <span aria-hidden="true" style={{ fontSize: 22 }}>✓</span>
          <div>
            <div style={{ fontFamily: theme.display, fontSize: 19, fontWeight: 700 }}>Help on the way</div>
            <div style={{ fontSize: 12.5, color: '#cfe3df' }}>{result.helpOnTheWay.by} took it at {clock(minutesOfDay(result.helpOnTheWay.at))}: {result.helpOnTheWay.text}</div>
          </div>
        </div>
      )}
      <Panel title={`You're on ${unit.name}`} sub={`${staffLabel} · today`} right={<StatusPill status={result.status} big />} tone={result.status}>
        <div style={{ fontSize: 15, fontWeight: 700, color: theme.text }}>
          {myZones.length ? `Your zone: ${myZones.join(' and ')}` : `No zone is assigned to ${staffLabel} yet. Check in with the charge nurse.`}
        </div>
        <div style={{ fontSize: 12.5, color: theme.sub, marginTop: 4 }}>{STATUS_WORD[result.status]}</div>
      </Panel>

      <Panel title="Next on the unit" sub="The next three hours">
        {upcoming.length === 0 ? <div style={{ fontSize: 13, color: theme.sub }}>Nothing scheduled in the next three hours.</div> : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
            {upcoming.map((g) => (
              <li key={g.id} style={{ display: 'grid', gridTemplateColumns: '82px 1fr auto', gap: 10, alignItems: 'center', fontSize: 13.5, padding: '6px 0', borderBottom: `1px solid ${theme.border}` }}>
                <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{timeLabel(g.time)}</span>
                <span>{g.status === 'not_running' && g.backup ? `${g.backup} (instead of ${g.type})` : g.type}<span style={{ color: theme.sub }}>{g.lead ? ` · ${g.lead}` : ' · no lead yet'}</span></span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: g.status === 'not_running' && !g.backup ? TONE.RED.fg : theme.sub }}>
                  {g.status === 'not_running' ? (g.backup ? 'Backup' : 'Not running') : GROUP_STATUSES.find((s) => s.id === g.status)?.label}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="How does the floor feel?" sub="Anonymous. Your name is not saved, and checks expire after 4 hours.">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {FLOOR_LEVELS.map((l) => (
            <Btn key={l.id} kind={l.id} onClick={() => { act('floorCheck', l.id); flash(`Thanks. "${l.label}" was recorded anonymously.`) }}>{l.label}</Btn>
          ))}
        </div>
      </Panel>

      <Panel title="Ask for a hand" sub="Goes straight to the house supervisor's view.">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} style={selectStyle}>
            {helpReasons.map((r) => <option key={r}>{r}</option>)}
          </select>
          <Btn onClick={() => { act('askForHand', { from: staffLabel, reason }); flash('Sent. You will see "Help on the way" here when a leader takes it.') }}>Ask for a hand</Btn>
        </div>
      </Panel>
      {sent && <div role="status" style={{ fontSize: 13, fontWeight: 700, color: theme.accent, marginBottom: 12 }}>{sent}</div>}
    </div>
  )
}

function ChargeView({ unit, us, result, config, act, nowMs, labels }) {
  const groupTypes = config.groupTypes || DEFAULT_CONFIG.groupTypes
  const backups = config.backupActivities || DEFAULT_CONFIG.backupActivities
  const [census, setCensus] = useState(us.census ?? '')
  const [form, setForm] = useState({ time: '', type: groupTypes[0], lead: '' })
  useEffect(() => { setCensus(us.census ?? '') }, [us.census, unit.id])
  const windowH = config.thresholds?.admissionsWindowHours || 8
  const admits = us.admissions.filter((a) => nowMs - a < windowH * 3600e3).length

  return (
    <div>
      <Panel title={unit.name} sub={`Charge nurse view · capacity ${unit.capacity || '—'}`} right={<StatusPill status={result.status} big />} tone={result.status}>
        <Signals result={result} />
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <Panel title="Census and admissions" sub="Counts only">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: 13, fontWeight: 600 }} htmlFor="flow-census">Census</label>
            <input id="flow-census" type="number" min="0" inputMode="numeric" value={census} onChange={(e) => setCensus(e.target.value)}
              onBlur={() => act('setCensus', census)} onKeyDown={(e) => { if (e.key === 'Enter') act('setCensus', census) }}
              style={{ ...selectStyle, width: 84 }} />
            <span style={{ fontSize: 12.5, color: theme.sub }}>of {unit.capacity || '—'}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
            <Btn onClick={() => act('logAdmission')}>+ Log an admission</Btn>
            {admits > 0 && <Btn kind="ghost" small onClick={() => act('undoAdmission')}>Undo last</Btn>}
          </div>
          <div style={{ fontSize: 12.5, color: theme.sub, marginTop: 8 }}>{admits} in the last {windowH} hours</div>
        </Panel>

        <Panel title="Zones this shift" sub="Assign by role. Clears each day.">
          <div style={{ display: 'grid', gap: 8 }}>
            {zonesFor(unit, config).map((z) => (
              <div key={z} style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: us.zones[z] ? theme.text : TONE.YELLOW.fg }}>{z}{!us.zones[z] && ' · open'}</span>
                <select aria-label={`${z} zone`} value={us.zones[z] || ''} onChange={(e) => act('assignZone', z, e.target.value)} style={selectStyle}>
                  <option value="">Nobody</option>
                  {labels.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Today's program" sub="If a group can't run, pick a backup activity so the time is still covered.">
        {us.groups.length === 0 && <div style={{ fontSize: 13, color: theme.sub, marginBottom: 10 }}>No groups planned yet today.</div>}
        <div style={{ display: 'grid', gap: 8 }}>
          {us.groups.map((g) => {
            const when = timeLabel(g.time)
            return (
              <div key={g.id} style={{ padding: '8px 0', borderBottom: `1px solid ${theme.border}` }}>
                <div className="flow-group" style={{ display: 'grid', gridTemplateColumns: '78px minmax(110px,1fr) 190px auto 24px', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{when}</span>
                  <span style={{ fontSize: 13 }}>{g.type}</span>
                  <select aria-label={`Lead for ${g.type} at ${when}`} value={g.lead} onChange={(e) => act('updateGroup', g.id, { lead: e.target.value })} style={{ ...selectStyle, width: '100%', borderColor: g.lead ? theme.border : TONE.YELLOW.line }}>
                    <option value="">No lead</option>
                    {labels.map((l) => <option key={l}>{l}</option>)}
                  </select>
                  <Segmented label={`Status of ${g.type} at ${when}`} options={GROUP_STATUSES} value={g.status} onChange={(v) => act('updateGroup', g.id, { status: v })} />
                  <button type="button" onClick={() => act('removeGroup', g.id)} aria-label={`Remove ${g.type} at ${when}`} style={{ border: 'none', background: 'none', color: theme.sub, cursor: 'pointer', fontSize: 16 }}>×</button>
                </div>
                {g.status === 'not_running' && (
                  <div className="flow-backup" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '8px 0 0 86px' }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: g.backup ? TONE.GREEN.fg : TONE.RED.fg }}>{g.backup ? 'Covered by a backup activity:' : 'Not running. Cover the time with:'}</span>
                    <select aria-label="Backup activity" value={g.backup || ''} onChange={(e) => act('updateGroup', g.id, { backup: e.target.value })} style={{ ...selectStyle, borderColor: g.backup ? theme.border : TONE.RED.line }}>
                      <option value="">Pick a backup activity</option>
                      {backups.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (!form.time) return; act('addGroup', form); setForm((f) => ({ ...f, time: '' })) }}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
          <input type="time" aria-label="Group time" value={form.time} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} required style={selectStyle} />
          <select aria-label="Group" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} style={selectStyle}>
            {groupTypes.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select aria-label="Lead" value={form.lead} onChange={(e) => setForm((f) => ({ ...f, lead: e.target.value }))} style={selectStyle}>
            <option value="">No lead yet</option>
            {labels.map((l) => <option key={l}>{l}</option>)}
          </select>
          <button type="submit" className="btn-press" style={{ ...selectStyle, background: theme.accent, color: '#fff', fontWeight: 700, border: `1px solid ${theme.accent}`, cursor: 'pointer' }}>Add group</button>
        </form>
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <Panel title="Floor check" sub="Anonymous; expires after 4 hours.">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {FLOOR_LEVELS.map((l) => <Btn key={l.id} kind={l.id} small onClick={() => act('floorCheck', l.id)}>{l.label}</Btn>)}
          </div>
        </Panel>
        <Panel title="What leaders see" sub="The asks for this unit, and who took them.">
          <AskList result={result} />
        </Panel>
      </div>
    </div>
  )
}

function AskList({ result, onTake }) {
  if (!result.asks.length) return <div style={{ fontSize: 13, color: theme.sub }}>No asks right now.</div>
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 7 }}>
      {result.asks.map((a) => (
        <li key={a.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center', fontSize: 13 }}>
          <span><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: TONE[a.level].solid, marginRight: 7 }} />{a.text}</span>
          {a.taken
            ? <span style={{ fontSize: 11.5, fontWeight: 700, color: TONE.GREEN.fg, whiteSpace: 'nowrap' }}>{a.taken.by} · {clock(minutesOfDay(a.taken.at))}</span>
            : onTake ? <Btn small onClick={() => onTake(a.id)} label={`Take: ${a.text}`}>Take it</Btn> : <span style={{ fontSize: 11.5, color: theme.sub }}>Open</span>}
        </li>
      ))}
    </ul>
  )
}

function LeaderView({ units, results, onTake, readOnly }) {
  const order = { RED: 0, YELLOW: 1, GREEN: 2 }
  const sorted = [...units].sort((a, b) => order[results[a.id].status] - order[results[b.id].status])
  const count = (s) => units.filter((u) => results[u.id].status === s).length
  const open = units.reduce((n, u) => n + results[u.id].asks.filter((a) => !a.taken).length, 0)
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 14 }}>
        {[['RED', count('RED'), 'need help now'], ['YELLOW', count('YELLOW'), 'need a hand soon'], ['GREEN', count('GREEN'), 'flowing'], [null, open, 'open asks']].map(([s, n, l]) => (
          <div key={l} style={{ background: '#fff', border: `1px solid ${s ? TONE[s].line : theme.border}`, borderRadius: 12, padding: '10px 14px' }}>
            <div style={{ fontFamily: theme.display, fontSize: 26, fontWeight: 700, color: s ? TONE[s].fg : theme.navy, lineHeight: 1.1 }}>{n}</div>
            <div style={{ fontSize: 12, color: theme.sub }}>{s ? `${n === 1 ? 'unit' : 'units'} ${l === 'flowing' ? 'flowing' : l.replace('need', n === 1 ? 'needs' : 'need')}` : `${l}`}</div>
          </div>
        ))}
      </div>
      {readOnly && <div style={{ fontSize: 12, color: theme.sub, marginBottom: 10 }}>Read-only for your role. House supervisors and administrators take asks.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
        {sorted.map((u) => {
          const r = results[u.id]
          return (
            <Panel key={u.id} title={u.name} sub={`${u.type === 'youth' ? 'Youth' : u.type === 'community' ? 'Community' : 'Adult'} · ${STATUS_WORD[r.status]}`} right={<StatusPill status={r.status} />}>
              <Signals result={r} />
              {r.asks.length > 0 && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${theme.border}` }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.2, textTransform: 'uppercase', color: theme.accent, marginBottom: 6 }}>How you can help</div>
                  <AskList result={r} onTake={readOnly ? null : (askId) => onTake(u.id, askId)} />
                </div>
              )}
            </Panel>
          )
        })}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- component */

/**
 * AcuiFlow™.
 *
 * Props: units, role ('staff' | 'charge' | 'leader'; setting it locks the
 * view), unitId, staffLabel, leaderLabel, uaiByUnit, config, storage
 * ({ get(key), set(key, value), optional subscribe(key, cb) }), storageKey,
 * showRoleSwitcher, readOnly (leader view without taking asks), pollMs.
 */
export default function AcuiFlow({
  units = DEMO_UNITS,
  role: lockedRole,
  unitId: initialUnitId,
  staffLabel = 'Float tech',
  leaderLabel = 'House supervisor',
  uaiByUnit = {},
  config = DEFAULT_CONFIG,
  storage,
  storageKey = 'acuiflow:v1',
  showRoleSwitcher = true,
  readOnly = false,
  pollMs = 5000,
}) {
  const cfg = useMemo(() => ({ ...DEFAULT_CONFIG, ...config, thresholds: { ...DEFAULT_CONFIG.thresholds, ...(config?.thresholds || {}) } }), [config])
  const store = useMemo(() => storage || defaultStorage(), [storage])
  const [state, setState] = useState(() => sanitizeFlowState(null, Date.now(), cfg))
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [pickedRole, setPickedRole] = useState(lockedRole || 'leader')
  const role = lockedRole || pickedRole
  const [unitId, setUnitId] = useState(initialUnitId || units[0]?.id)
  useEffect(() => { if (initialUnitId) setUnitId(initialUnitId) }, [initialUnitId])
  const unit = units.find((u) => u.id === unitId) || units[0]

  const read = useCallback(async () => {
    const raw = await store.get(storageKey)
    return sanitizeFlowState(raw, Date.now(), cfg)
  }, [store, storageKey, cfg])

  const refresh = useCallback(async () => {
    try {
      setState(await read())
      setNowMs(Date.now())
      setLoaded(true)
      setError('')
    } catch {
      setLoaded(true)
      setError('AcuiFlow could not load the latest. It will keep trying.')
    }
  }, [read])

  // Load, then keep up with other people's changes.
  useEffect(() => {
    refresh()
    let unsub = null
    if (typeof store.subscribe === 'function') {
      unsub = store.subscribe(storageKey, (raw) => {
        setState(sanitizeFlowState(raw, Date.now(), cfg))
        setLoaded(true)
      })
    }
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') refresh()
    }, pollMs)
    const tick = setInterval(() => setNowMs(Date.now()), 30000)
    return () => { clearInterval(timer); clearInterval(tick); if (unsub) unsub() }
  }, [refresh, store, storageKey, pollMs, cfg])

  // Every change reads the latest shared document first, applies one action
  // and writes the result, so two people's changes rarely overwrite each other.
  const queue = useRef(Promise.resolve())
  const apply = useCallback((targetUnitId, action, ...args) => {
    queue.current = queue.current.then(async () => {
      const now = Date.now()
      try {
        const latest = await read()
        const next = sanitizeFlowState(flowActions[action](latest, targetUnitId, ...args, now), now, cfg)
        await store.set(storageKey, JSON.stringify(next))
        setState(next)
        setNowMs(now)
        setError('')
      } catch {
        setError('Not saved. Check the connection and try again.')
      }
    })
    return queue.current
  }, [read, store, storageKey, cfg])
  const act = useCallback((action, ...args) => apply(unit?.id, action, ...args), [apply, unit?.id])

  const results = useMemo(() => {
    const out = {}
    for (const u of units) out[u.id] = assessUnit(u, state.units[u.id] || emptyUnitState(), cfg, nowMs, uaiByUnit)
    return out
  }, [units, state, cfg, nowMs, uaiByUnit])

  const labels = useMemo(() => {
    const base = cfg.roleLabels || DEFAULT_CONFIG.roleLabels
    const extra = roleLabel(staffLabel)
    return extra && !base.some((l) => l.toLowerCase() === extra.toLowerCase()) ? [...base, extra] : base
  }, [cfg, staffLabel])

  if (!units.length) {
    return <Panel title="AcuiFlow" sub="No inpatient units yet. Add a unit in Settings to start."><Notice /></Panel>
  }
  const us = state.units[unit.id] || emptyUnitState()
  const staffName = roleLabel(staffLabel) || 'Staff'

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <AcuiFlowMark size={40} />
          <div>
            <div style={{ fontFamily: theme.display, fontSize: 22, fontWeight: 700, color: theme.text, lineHeight: 1.1 }}>AcuiFlow™</div>
            <div style={{ fontSize: 12.5, color: theme.sub }}>Keeps the unit's day flowing, and tells leaders how to help.</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {role !== 'leader' && (lockedRole !== 'staff' || !initialUnitId) && (
            <select aria-label="Unit" value={unit.id} onChange={(e) => setUnitId(e.target.value)} style={selectStyle}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
          {showRoleSwitcher && !lockedRole && (
            <Segmented label="View" value={pickedRole} onChange={setPickedRole}
              options={[{ id: 'staff', label: 'Staff' }, { id: 'charge', label: 'Charge nurse' }, { id: 'leader', label: 'Leader' }]} />
          )}
        </div>
      </div>

      {error && <div role="alert" style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 8, background: TONE.RED.bg, border: `1px solid ${TONE.RED.line}`, color: TONE.RED.fg, fontSize: 12.5, fontWeight: 600 }}>{error}</div>}
      {!loaded ? <div style={{ fontSize: 13, color: theme.sub }}>Loading AcuiFlow…</div> : (
        <>
          {role === 'staff' && <StaffView unit={unit} us={us} result={results[unit.id]} config={cfg} staffLabel={staffName} act={act} nowMs={nowMs} />}
          {role === 'charge' && <ChargeView unit={unit} us={us} result={results[unit.id]} config={cfg} act={act} nowMs={nowMs} labels={labels} />}
          {role === 'leader' && <LeaderView units={units} results={results} readOnly={readOnly} onTake={(uid, askId) => apply(uid, 'takeAsk', askId, leaderLabel)} />}
        </>
      )}
      <Notice />
    </div>
  )
}
