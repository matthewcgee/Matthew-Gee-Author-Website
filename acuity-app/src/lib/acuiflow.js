// AcuiFlow™ — keeps the unit's day flowing and tells leaders how to help.
//
// Operational only. The shared AcuiFlow document holds unit-level counts,
// program status, shift zone assignments by role label, anonymous floor
// checks and requests for a hand. It holds no patient information: no names,
// rooms, diagnoses, events, discharge status or attendance. Every value is
// chosen from a list or is a count, and anything else is dropped when the
// document is read (sanitizeFlowState), so a stray field can't be stored.
//
// AcuiFlow is not a record. Clinical documentation stays in Epic.

/* ----------------------------------------------------------------- config */

// Guardrails, not settings: they are not part of the calibration.
export const FLOOR_CHECK_TTL_MS = 4 * 60 * 60 * 1000 // anonymous floor checks expire after 4 hours
export const REQUEST_TTL_MS = 8 * 60 * 60 * 1000 // a request for a hand is dropped after 8 hours
export const TAKEN_TTL_MS = 2 * 60 * 60 * 1000 // "help on the way" lasts at most 2 hours
export const ADMISSION_TTL_MS = 24 * 60 * 60 * 1000 // admission counts kept for a day

export const FLOW_STAGES = ['GREEN', 'YELLOW', 'RED']
export const FLOOR_LEVELS = [
  { id: 'calm', label: 'Calm' },
  { id: 'tense', label: 'Tense' },
  { id: 'escalating', label: 'Escalating' },
]
export const GROUP_STATUSES = [
  { id: 'planned', label: 'Planned' },
  { id: 'running', label: 'Running' },
  { id: 'not_running', label: 'Not running' },
  { id: 'done', label: 'Done' },
]
export const UNIT_TYPES = ['adult', 'youth', 'community']

// Every threshold the status engine uses. Each hospital tunes these through
// the governed AcuiCalc™ calibration (Administrator only, with a reason and
// reviewers, versioned and audited), the same way it tunes AcuiCalc™ zones.
export const FLOW_THRESHOLDS = Object.freeze({
  programWindowMin: 120, // look this far ahead for program gaps
  programGapYellow: 1, // groups not running (with no backup) in the window
  programGapRed: 2,
  openStretchMin: 60, // an open stretch this long with nothing planned
  admissionsWindowHours: 8,
  admissionsYellow: 3,
  admissionsRed: 5,
  censusYellowPct: 90,
  censusRedPct: 100,
  floorWindowMin: 60,
  floorTenseYellow: 2, // "tense" floor checks in the window
  floorEscalatingRed: 1, // "escalating" floor checks in the window
  helpWindowMin: 30, // a request for a hand counts for this long
  yellowSignalsForRed: 4, // this many YELLOW signals together make the unit RED
})

// Allowed ranges, checked whenever thresholds are calibrated.
export const FLOW_THRESHOLD_SPEC = Object.freeze({
  programWindowMin: { label: 'Look-ahead for program gaps', unit: 'minutes', min: 30, max: 480 },
  programGapYellow: { label: 'Program gaps for YELLOW', unit: 'groups', min: 1, max: 10 },
  programGapRed: { label: 'Program gaps for RED', unit: 'groups', min: 1, max: 10 },
  openStretchMin: { label: 'Open stretch with nothing planned', unit: 'minutes', min: 15, max: 240 },
  admissionsWindowHours: { label: 'Admissions window', unit: 'hours', min: 1, max: 24 },
  admissionsYellow: { label: 'Admissions for YELLOW', unit: 'admissions', min: 1, max: 30 },
  admissionsRed: { label: 'Admissions for RED', unit: 'admissions', min: 1, max: 30 },
  censusYellowPct: { label: 'Census for YELLOW', unit: '% of capacity', min: 50, max: 150 },
  censusRedPct: { label: 'Census for RED', unit: '% of capacity', min: 50, max: 150 },
  floorWindowMin: { label: 'Floor check window', unit: 'minutes', min: 15, max: 240 },
  floorTenseYellow: { label: '"Tense" checks for YELLOW', unit: 'checks', min: 1, max: 10 },
  floorEscalatingRed: { label: '"Escalating" checks for RED', unit: 'checks', min: 1, max: 10 },
  helpWindowMin: { label: 'A request for a hand counts for', unit: 'minutes', min: 5, max: 240 },
  yellowSignalsForRed: { label: 'YELLOW signals that make a unit RED', unit: 'signals', min: 2, max: 9 },
})

// Pairs that must stay in order: the YELLOW value below the RED value.
const ORDERED_PAIRS = [
  ['programGapYellow', 'programGapRed'],
  ['admissionsYellow', 'admissionsRed'],
  ['censusYellowPct', 'censusRedPct'],
]

export const DEFAULT_CONFIG = Object.freeze({
  thresholds: FLOW_THRESHOLDS,
  programDay: Object.freeze({ start: '08:00', end: '21:00', groupMinutes: 60 }),
  zones: Object.freeze({
    adult: ['Hall A', 'Hall B', 'Dayroom', 'Nursing station'],
    youth: ['Hall', 'Dayroom', 'Classroom', 'Nursing station'],
    community: ['Hall', 'Dayroom', 'Nursing station'],
  }),
  groupTypes: Object.freeze([
    'Community meeting', 'Coping skills', 'Psychoeducation', 'Goals group', 'Medication education',
    'Recreation', 'Art', 'Music', 'Exercise', 'Mindfulness', 'School', 'Wrap-up group',
  ]),
  backupActivities: Object.freeze([
    'Walk and talk', 'Mindfulness and grounding', 'Cards and board games', 'Coloring and journaling',
    'Movie with discussion', 'Courtyard time', 'Music listening', 'Puzzle table',
  ]),
  roleLabels: Object.freeze([
    'Charge nurse', 'RN', 'BHT', 'MHT', 'Float tech', 'Float RN', 'Recreation therapist', 'Social worker', 'OT', 'Teacher',
  ]),
  helpReasons: Object.freeze([
    'Need another set of hands', 'Tension is building', 'Need break cover', 'Admission arriving', 'Group needs a second staff member',
  ]),
})

// Fictional units for the stand-alone demo. The host app passes its own.
export const DEMO_UNITS = Object.freeze([
  { id: 'maple', name: 'Maple', type: 'adult', capacity: 20 },
  { id: 'cedar', name: 'Cedar', type: 'youth', capacity: 12 },
  { id: 'birch', name: 'Birch', type: 'community', capacity: 16 },
])

/* ---------------------------------------------------------------- helpers */

const MIN = 60 * 1000
const pad = (n) => String(n).padStart(2, '0')

export function localDay(now) {
  const d = new Date(now)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function minutesOfDay(now) {
  const d = new Date(now)
  return d.getHours() * 60 + d.getMinutes()
}

export function parseHHMM(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''))
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2])
  if (h > 23 || mi > 59) return null
  return h * 60 + mi
}

export function fmtHHMM(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

/** 12-hour clock for people: "2:30 PM". */
export function clock(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${h % 12 || 12}:${pad(m % 60)} ${h < 12 ? 'AM' : 'PM'}`
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback)
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/
// A role label ("BHT", "Float tech"): letters, spaces and a little punctuation.
// The interface only ever offers role labels; this keeps anything else out.
const LABEL_RE = /^[A-Za-z][A-Za-z .&/()-]{0,29}$/
export const roleLabel = (v) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  return LABEL_RE.test(s) ? s : ''
}

let counter = 0
export function flowId(now = Date.now()) {
  counter = (counter + 1) % 1e6
  return `${now.toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`
}

/** Thresholds with any missing or invalid value filled from the shipped defaults. */
export function flowThresholds(t) {
  const out = { ...FLOW_THRESHOLDS }
  for (const k of Object.keys(FLOW_THRESHOLDS)) {
    const v = Number(t?.[k])
    if (t && t[k] !== '' && t[k] != null && Number.isFinite(v)) out[k] = v
  }
  return out
}

/** Problems with a set of AcuiFlow thresholds; empty when valid. */
export function validateFlowThresholds(t) {
  const errors = []
  for (const k of Object.keys(t || {})) {
    if (!FLOW_THRESHOLD_SPEC[k]) errors.push(`"${k}" is not an AcuiFlow threshold.`)
  }
  for (const [k, spec] of Object.entries(FLOW_THRESHOLD_SPEC)) {
    const v = t?.[k]
    if (typeof v !== 'number' || !Number.isInteger(v)) errors.push(`AcuiFlow: ${spec.label} must be a whole number.`)
    else if (v < spec.min || v > spec.max) errors.push(`AcuiFlow: ${spec.label} must be between ${spec.min} and ${spec.max} ${spec.unit}.`)
  }
  for (const [y, r] of ORDERED_PAIRS) {
    if (Number.isInteger(t?.[y]) && Number.isInteger(t?.[r]) && !(t[y] < t[r])) {
      errors.push(`AcuiFlow: ${FLOW_THRESHOLD_SPEC[y].label} must be below ${FLOW_THRESHOLD_SPEC[r].label.toLowerCase()}.`)
    }
  }
  return errors
}

export function zonesFor(unit, config = DEFAULT_CONFIG) {
  const z = config?.zones || DEFAULT_CONFIG.zones
  return z[unit?.type] || z.adult || []
}

/* ------------------------------------------------------------------ state */

export function emptyUnitState() {
  return { census: null, admissions: [], groups: [], zones: {}, checks: [], requests: [], taken: {} }
}

export function emptyFlowState(now = Date.now()) {
  return { v: 1, day: localDay(now), updatedAt: null, units: {} }
}

/**
 * Keep only the fields AcuiFlow knows, with values of the right type, and drop
 * everything that has expired. Runs on every read and before every write.
 */
export function sanitizeFlowState(raw, now = Date.now(), config = DEFAULT_CONFIG) {
  let src = raw
  if (typeof src === 'string') {
    try { src = JSON.parse(src) } catch { src = null }
  }
  const day = localDay(now)
  const out = emptyFlowState(now)
  if (!src || typeof src !== 'object') return out
  out.updatedAt = num(src.updatedAt)
  // Zone assignments, the program schedule and "taken" marks clear each day.
  const sameDay = src.day === day
  const groupTypes = config?.groupTypes || DEFAULT_CONFIG.groupTypes
  const backups = config?.backupActivities || DEFAULT_CONFIG.backupActivities
  const helpReasons = config?.helpReasons || DEFAULT_CONFIG.helpReasons
  for (const [unitId, u] of Object.entries(src.units || {})) {
    if (!ID_RE.test(unitId) || !u || typeof u !== 'object') continue
    const s = emptyUnitState()
    const census = num(u.census)
    s.census = census != null && census >= 0 && census <= 500 ? Math.round(census) : null
    s.admissions = (Array.isArray(u.admissions) ? u.admissions : []).map(num).filter((t) => t != null && now - t < ADMISSION_TTL_MS && t <= now + MIN)
    s.checks = (Array.isArray(u.checks) ? u.checks : [])
      .map((c) => ({ at: num(c?.at), level: oneOf(c?.level, FLOOR_LEVELS.map((l) => l.id), null) }))
      .filter((c) => c.at != null && c.level && now - c.at < FLOOR_CHECK_TTL_MS && c.at <= now + MIN)
    s.requests = (Array.isArray(u.requests) ? u.requests : [])
      .map((r) => ({ id: str(r?.id, 40), at: num(r?.at), from: roleLabel(r?.from) || 'Staff', reason: oneOf(r?.reason, helpReasons, helpReasons[0]) }))
      .filter((r) => ID_RE.test(r.id) && r.at != null && now - r.at < REQUEST_TTL_MS && r.at <= now + MIN)
    if (sameDay) {
      s.groups = (Array.isArray(u.groups) ? u.groups : [])
        .map((g) => ({
          id: str(g?.id, 40),
          time: parseHHMM(g?.time) == null ? null : fmtHHMM(parseHHMM(g.time)),
          type: oneOf(g?.type, groupTypes, null),
          lead: roleLabel(g?.lead),
          status: oneOf(g?.status, GROUP_STATUSES.map((x) => x.id), 'planned'),
          backup: oneOf(g?.backup, backups, null),
        }))
        .filter((g) => ID_RE.test(g.id) && g.time && g.type)
        .sort((a, b) => parseHHMM(a.time) - parseHHMM(b.time))
      const knownZones = new Set(Object.values(config?.zones || DEFAULT_CONFIG.zones).flat())
      for (const [zone, label] of Object.entries(u.zones || {})) {
        const l = roleLabel(label)
        if (knownZones.has(zone) && l) s.zones[zone] = l
      }
      for (const [askId, t] of Object.entries(u.taken || {})) {
        const at = num(t?.at)
        const by = roleLabel(t?.by)
        if (str(askId, 80) && at != null && by && now - at < TAKEN_TTL_MS) s.taken[str(askId, 80)] = { by, at }
      }
    }
    out.units[unitId] = s
  }
  return out
}

function withUnit(state, unitId, now, fn) {
  const next = sanitizeFlowState(state, now)
  const unit = next.units[unitId] || emptyUnitState()
  next.units[unitId] = fn(unit) || unit
  next.updatedAt = now
  return next
}

/* --------------------------------------------------------------- actions */
// Each takes the current state and returns the next one. The caller reads the
// latest shared document, applies the action and writes the result.

export const flowActions = {
  setCensus: (state, unitId, census, now) => withUnit(state, unitId, now, (u) => {
    const n = Number(census)
    u.census = census === '' || census == null || !Number.isFinite(n) ? null : Math.max(0, Math.round(n))
  }),
  logAdmission: (state, unitId, now) => withUnit(state, unitId, now, (u) => { u.admissions.push(now) }),
  undoAdmission: (state, unitId, now) => withUnit(state, unitId, now, (u) => { u.admissions.sort((a, b) => a - b).pop() }),
  addGroup: (state, unitId, { time, type, lead = '' }, now) => withUnit(state, unitId, now, (u) => {
    if (parseHHMM(time) == null || !type) return
    u.groups.push({ id: flowId(now), time: fmtHHMM(parseHHMM(time)), type, lead: roleLabel(lead), status: 'planned', backup: null })
    u.groups.sort((a, b) => parseHHMM(a.time) - parseHHMM(b.time))
  }),
  updateGroup: (state, unitId, groupId, patch, now) => withUnit(state, unitId, now, (u) => {
    u.groups = u.groups.map((g) => {
      if (g.id !== groupId) return g
      const next = { ...g }
      if ('lead' in patch) next.lead = roleLabel(patch.lead)
      if ('status' in patch) {
        next.status = patch.status
        if (patch.status !== 'not_running') next.backup = null
      }
      if ('backup' in patch) next.backup = patch.backup || null
      return next
    })
  }),
  removeGroup: (state, unitId, groupId, now) => withUnit(state, unitId, now, (u) => { u.groups = u.groups.filter((g) => g.id !== groupId) }),
  assignZone: (state, unitId, zone, label, now) => withUnit(state, unitId, now, (u) => {
    if (roleLabel(label)) u.zones[zone] = roleLabel(label)
    else delete u.zones[zone]
  }),
  floorCheck: (state, unitId, level, now) => withUnit(state, unitId, now, (u) => { u.checks.push({ at: now, level }) }),
  askForHand: (state, unitId, { from, reason }, now) => withUnit(state, unitId, now, (u) => {
    u.requests.push({ id: flowId(now), at: now, from: roleLabel(from) || 'Staff', reason })
  }),
  takeAsk: (state, unitId, askId, by, now) => withUnit(state, unitId, now, (u) => { u.taken[askId] = { by: roleLabel(by) || 'Leader', at: now } }),
}

/* ------------------------------------------------------------ the engine */

function signal(id, level, label, detail) {
  return { id, level, label, detail }
}

/**
 * The status engine. Each signal is YELLOW or RED. Any RED signal, or
 * `yellowSignalsForRed` YELLOW signals together, makes the unit RED; one or
 * more YELLOW makes it YELLOW; otherwise GREEN.
 *
 * Returns { status, signals, asks, helpOnTheWay }. Each ask is something a
 * leader can do for the unit; asks keep a stable id so taking one sticks.
 */
export function assessUnit(unit, unitState, config = DEFAULT_CONFIG, now = Date.now(), uaiByUnit = {}) {
  const t = flowThresholds(config?.thresholds)
  const day = config?.programDay || DEFAULT_CONFIG.programDay
  const groupMin = Number(day.groupMinutes) || 60
  const u = unitState || emptyUnitState()
  const nowMin = minutesOfDay(now)
  const signals = []
  const asks = []
  const ask = (id, level, text) => asks.push({ id, level, text, taken: u.taken?.[id] || null })

  const groups = (u.groups || []).map((g) => ({ ...g, start: parseHHMM(g.time) })).filter((g) => g.start != null)
  const uncovered = (g) => g.status === 'not_running' && !g.backup

  // 1. Program gaps in the look-ahead window: groups not running, with no backup.
  const gaps = groups.filter((g) => uncovered(g) && g.start + groupMin > nowMin && g.start <= nowMin + t.programWindowMin)
  if (gaps.length >= t.programGapRed) {
    signals.push(signal('program-gap', 'RED', `${gaps.length} groups not running in the next ${t.programWindowMin / 60} hours`, gaps.map((g) => `${g.type} ${clock(g.start)}`).join(', ')))
  } else if (gaps.length >= t.programGapYellow) {
    signals.push(signal('program-gap', 'YELLOW', `${gaps.length === 1 ? 'A group is' : `${gaps.length} groups are`} not running in the next ${t.programWindowMin / 60} hours`, gaps.map((g) => `${g.type} ${clock(g.start)}`).join(', ')))
  }
  for (const g of gaps) ask(`gap:${g.id}`, gaps.length >= t.programGapRed ? 'RED' : 'YELLOW', `Help cover ${g.type} at ${clock(g.start)}: send a lead, or a hand for a backup activity`)

  // 2. A group later today with no lead.
  const noLead = groups.filter((g) => g.start > nowMin && !g.lead && g.status !== 'not_running' && g.status !== 'done')
  if (noLead.length) {
    signals.push(signal('no-lead', 'YELLOW', `${noLead.length === 1 ? 'A group' : `${noLead.length} groups`} later today with no lead`, noLead.map((g) => `${g.type} ${clock(g.start)}`).join(', ')))
    for (const g of noLead) ask(`lead:${g.id}`, 'YELLOW', `Name a lead for ${g.type} at ${clock(g.start)}`)
  }

  // 3. An open stretch with nothing planned, between now and the end of the program day.
  const dayStart = parseHHMM(day.start) ?? 480
  const dayEnd = parseHHMM(day.end) ?? 1260
  const from = Math.max(nowMin, dayStart)
  if (from < dayEnd) {
    const busy = groups
      .filter((g) => !uncovered(g))
      .map((g) => [g.start, g.start + groupMin])
      .filter(([, e]) => e > from)
      .sort((a, b) => a[0] - b[0])
    let cursor = from
    let open = null
    for (const [s, e] of busy) {
      if (s - cursor >= t.openStretchMin) { open = [cursor, s]; break }
      cursor = Math.max(cursor, e)
    }
    if (!open && dayEnd - cursor >= t.openStretchMin) open = [cursor, dayEnd]
    if (open) {
      signals.push(signal('open-stretch', 'YELLOW', `${clock(open[0])} to ${clock(open[1])} has nothing planned`, `${Math.round(open[1] - open[0])} minutes open`))
      ask(`open:${fmtHHMM(open[0])}`, 'YELLOW', `Help plan ${clock(open[0])} to ${clock(open[1])}: nothing is scheduled`)
    }
  }

  // 4. Admissions in the window.
  const admits = (u.admissions || []).filter((a) => now - a < t.admissionsWindowHours * 60 * MIN && a <= now).length
  if (admits >= t.admissionsRed) {
    signals.push(signal('admissions', 'RED', `${admits} admissions in the last ${t.admissionsWindowHours} hours`))
    ask('admissions', 'RED', `Hold the next admission if you can: ${admits} in ${t.admissionsWindowHours} hours`)
  } else if (admits >= t.admissionsYellow) {
    signals.push(signal('admissions', 'YELLOW', `${admits} admissions in the last ${t.admissionsWindowHours} hours`))
    ask('admissions', 'YELLOW', `Pace admissions: ${admits} in ${t.admissionsWindowHours} hours`)
  }

  // 5. Census against capacity.
  const cap = Number(unit?.capacity)
  if (u.census != null && cap > 0) {
    const pct = (u.census / cap) * 100
    if (pct >= t.censusRedPct) {
      signals.push(signal('census', 'RED', `At capacity: ${u.census} of ${cap}`))
      ask('census', 'RED', `Check before placing the next admission: ${u.census} of ${cap}`)
    } else if (pct >= t.censusYellowPct) {
      signals.push(signal('census', 'YELLOW', `Census ${u.census} of ${cap} (${Math.round(pct)}%)`))
      ask('census', 'YELLOW', `Census is near capacity: ${u.census} of ${cap}`)
    }
  }

  // 6. Anonymous floor checks in the window.
  const recent = (u.checks || []).filter((c) => now - c.at < t.floorWindowMin * MIN && c.at <= now)
  const escalating = recent.filter((c) => c.level === 'escalating').length
  const tense = recent.filter((c) => c.level === 'tense').length
  if (escalating >= t.floorEscalatingRed) {
    signals.push(signal('floor', 'RED', 'Staff report the floor is escalating', `${escalating} in the last ${t.floorWindowMin} minutes`))
    ask('floor', 'RED', 'Go to the floor now: staff report it is escalating')
  } else if (tense >= t.floorTenseYellow) {
    signals.push(signal('floor', 'YELLOW', 'Staff report the floor is tense', `${tense} in the last ${t.floorWindowMin} minutes`))
    ask('floor', 'YELLOW', 'Check in on the floor: tension reported in the last hour')
  }

  // 7. A zone with nobody assigned.
  const empty = zonesFor(unit, config).filter((z) => !u.zones?.[z])
  if (empty.length) {
    signals.push(signal('zones', 'YELLOW', `${empty.length === 1 ? 'A zone has' : `${empty.length} zones have`} nobody assigned`, empty.join(', ')))
    for (const z of empty) ask(`zone:${z}`, 'YELLOW', `Cover the ${z} zone: nobody is assigned`)
  }

  // 8. Staff asked for a hand.
  const hands = (u.requests || []).filter((r) => now - r.at < t.helpWindowMin * MIN && r.at <= now)
  if (hands.length) {
    signals.push(signal('help', 'YELLOW', `Staff asked for a hand${hands.length > 1 ? ` (${hands.length})` : ''}`, hands.map((r) => `${r.from}: ${r.reason}`).join('; ')))
    for (const r of hands) ask(`hand:${r.id}`, 'YELLOW', `${r.from} asked for a hand: ${r.reason.toLowerCase()}`)
  }

  // 9. The Acuitas acuity zone for the unit, from AcuiCalc™ and AcuiScale™.
  const uai = uaiByUnit?.[unit?.id]
  if (uai && (uai.stage === 'YELLOW' || uai.stage === 'RED')) {
    const lever = Math.max(0, Math.round(Number(uai.lever) || 0))
    signals.push(signal('acuitas', uai.stage, `Acuitas acuity is ${uai.stage}`, lever ? `${lever} more staff would return it to GREEN` : ''))
    ask('acuitas', uai.stage, lever ? `Send ${lever} staff to bring ${unit?.name || 'the unit'} back to GREEN` : `Review staffing: Acuitas acuity is ${uai.stage}`)
  }

  const reds = signals.filter((s) => s.level === 'RED').length
  const yellows = signals.filter((s) => s.level === 'YELLOW').length
  const status = reds > 0 || yellows >= t.yellowSignalsForRed ? 'RED' : yellows > 0 ? 'YELLOW' : 'GREEN'

  // RED asks first, then by kind.
  asks.sort((a, b) => (a.level === b.level ? 0 : a.level === 'RED' ? -1 : 1))
  const takenAsks = asks.filter((a) => a.taken && now - a.taken.at < TAKEN_TTL_MS)
  const helpOnTheWay = takenAsks.length
    ? takenAsks.reduce((m, a) => (!m || a.taken.at > m.at ? { by: a.taken.by, at: a.taken.at, text: a.text } : m), null)
    : null
  return { status, signals, asks, helpOnTheWay }
}

/* ----------------------------------------------------------------- demo */

/**
 * A realistic day for demonstrations: one unit RED, one YELLOW, one GREEN.
 * Role labels only. The schedule spans the program day and each group's
 * status follows the clock, so the demo always looks current.
 */
export function demoFlowState(units = DEMO_UNITS, now = Date.now(), config = DEFAULT_CONFIG) {
  const state = emptyFlowState(now)
  const nowMin = minutesOfDay(now)
  const day = config?.programDay || DEFAULT_CONFIG.programDay
  const start = parseHHMM(day.start) ?? 480
  const end = parseHHMM(day.end) ?? 1260
  const len = Number(day.groupMinutes) || 60
  const TYPES = ['Community meeting', 'Coping skills', 'Recreation', 'Psychoeducation', 'Art', 'Goals group', 'Exercise', 'Mindfulness', 'Music', 'Medication education', 'Recreation', 'Wrap-up group', 'Mindfulness']
  const LEADS = ['Charge nurse', 'BHT', 'Recreation therapist', 'RN', 'Recreation therapist', 'Social worker', 'BHT', 'BHT', 'Recreation therapist', 'RN', 'BHT', 'RN', 'BHT']
  const fullDay = () => {
    const out = []
    for (let t = start, k = 0; t + len <= end; t += len, k++) {
      const status = t + len <= nowMin ? 'done' : t <= nowMin ? 'running' : 'planned'
      out.push({ id: flowId(now), time: fmtHHMM(t), type: TYPES[k % TYPES.length], lead: LEADS[k % LEADS.length], status, backup: null })
    }
    return out
  }
  const upcoming = (groups) => groups.filter((g) => g.status === 'planned')
  units.forEach((unit, i) => {
    const zones = zonesFor(unit, config)
    const s = emptyUnitState()
    const cap = Number(unit.capacity) || 16
    s.groups = fullDay()
    zones.forEach((z) => { s.zones[z] = 'BHT' })
    s.zones[zones[zones.length - 1]] = 'Charge nurse'
    if (i % 3 === 0) {
      // RED: the next two groups can't run, the floor is escalating, the unit is full.
      s.census = cap
      upcoming(s.groups).slice(0, 2).forEach((g) => { g.status = 'not_running' })
      delete s.zones[zones[1]]
      s.checks = [{ at: now - 40 * MIN, level: 'tense' }, { at: now - 12 * MIN, level: 'escalating' }]
      s.admissions = [now - 7 * 60 * MIN, now - 4 * 60 * MIN, now - 90 * MIN]
    } else if (i % 3 === 1) {
      // YELLOW: a group later today with no lead, and a request for a hand.
      s.census = Math.max(1, cap - 3)
      const later = upcoming(s.groups)
      if (later.length) later[Math.min(1, later.length - 1)].lead = ''
      s.checks = [{ at: now - 25 * MIN, level: 'calm' }]
      s.requests = [{ id: flowId(now), at: now - 10 * MIN, from: 'BHT', reason: 'Need break cover' }]
      s.admissions = [now - 5 * 60 * MIN]
    } else {
      // GREEN: a full schedule, every zone covered.
      s.census = Math.max(1, cap - 5)
      s.checks = [{ at: now - 30 * MIN, level: 'calm' }, { at: now - 5 * MIN, level: 'calm' }]
    }
    state.units[unit.id] = s
  })
  state.updatedAt = now
  return sanitizeFlowState(state, now, config)
}
