import React, { useState } from 'react'
import { Card, Field, Button, theme } from './ui.jsx'
import { uid, today } from '../lib/storage.js'
import { DEPLOYMENT_SOURCES } from '../lib/cost.js'
import AcuitasLogo from './AcuitasLogo.jsx'

const emptyForm = () => ({
  date: today(),
  shift: 'AM',
  staffName: '',
  role: '',
  fromLocId: '',
  toLocId: '',
  hours: '',
  source: '',
  reason: '',
  notes: '',
})

function locName(locations, id) {
  const l = locations.find((loc) => loc.id === id)
  return l ? l.name : (id ? '—' : 'Float pool / off-unit')
}

export default function Deployments({ locations, deployments, onAdd, onRemove, onOpenFlow }) {
  const [form, setForm] = useState(emptyForm)
  // The deployment just logged, so AcuiFlow™ can be opened for that person.
  const [justLogged, setJustLogged] = useState(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    if (!form.staffName || !form.toLocId) return
    const deployment = {
      id: uid(),
      date: form.date,
      shift: form.shift,
      staffName: form.staffName,
      role: form.role,
      fromLocId: form.fromLocId || null,
      toLocId: form.toLocId,
      hours: form.hours === '' ? null : Number(form.hours),
      // Where the staff member came from, for cost reporting. Reassignment is
      // implied by a "from" unit; otherwise float pool unless set.
      source: form.fromLocId ? 'internal' : (form.source || 'float'),
      reason: form.reason,
      notes: form.notes,
      createdAt: Date.now(),
    }
    onAdd(deployment)
    setJustLogged(deployment)
    setForm((f) => emptyForm())
  }

  const remove = (id) => {
    onRemove(id)
  }

  const sorted = deployments.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <AcuitasLogo size={26} dark={false} showWordmark={false} />
          <div style={{ fontFamily: theme.display, fontSize: 18, fontWeight: 700 }}>Staff Deployments</div>
        </div>
        <div style={{ fontSize: 12.5, color: theme.sub }}>
          Track who was deployed where and when to offset acuity, for budgeting and reporting.
        </div>
      </div>

      <Card title="Log a Deployment">
        <form onSubmit={submit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 12 }}>
            <Field label="Date">
              <input type="date" value={form.date} onChange={set('date')} required />
            </Field>
            <Field label="Shift">
              <select value={form.shift} onChange={set('shift')}>
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </Field>
            <Field label="Staff Name">
              <input type="text" value={form.staffName} onChange={set('staffName')} placeholder="e.g. J. Alvarez, RN" required />
            </Field>
            <Field label="Role" hint="Optional">
              <input type="text" value={form.role} onChange={set('role')} placeholder="e.g. RN, BHT, MHT" />
            </Field>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 12 }}>
            <Field label="Deployed From" hint="Optional — leave blank for float pool">
              <select value={form.fromLocId} onChange={set('fromLocId')}>
                <option value="">Float pool / off-unit</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} — {l.facility}</option>
                ))}
              </select>
            </Field>
            <Field label="Deployed To">
              <select value={form.toLocId} onChange={set('toLocId')} required>
                <option value="">Select a location…</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} — {l.facility}</option>
                ))}
              </select>
            </Field>
            <Field label="Hours" hint="Optional">
              <input type="number" min="0" step="0.5" value={form.hours} onChange={set('hours')} />
            </Field>
            <Field label="Source" hint="For cost reporting">
              <select value={form.fromLocId ? 'internal' : form.source} onChange={set('source')} disabled={!!form.fromLocId}>
                <option value="">Float pool</option>
                <option value="overtime">{DEPLOYMENT_SOURCES.overtime}</option>
                <option value="agency">{DEPLOYMENT_SOURCES.agency}</option>
                {form.fromLocId && <option value="internal">{DEPLOYMENT_SOURCES.internal}</option>}
              </select>
            </Field>
            <Field label="Reason" hint="Optional">
              <input type="text" value={form.reason} onChange={set('reason')} placeholder="e.g. acuity surge, census cap" />
            </Field>
          </div>

          <Field label="Notes" hint="Optional">
            <textarea rows={2} value={form.notes} onChange={set('notes')} />
          </Field>

          <div style={{ marginTop: 14 }}>
            <Button type="submit">Log Deployment</Button>
          </div>
        </form>
        {justLogged && onOpenFlow && (
          <div role="status" style={{ marginTop: 14, padding: '10px 12px', borderRadius: 10, background: theme.accentSoft, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>
              <b>{justLogged.staffName}</b> deployed to <b>{locName(locations, justLogged.toLocId)}</b>. AcuiFlow™ shows them their zone, the next groups and how to ask for a hand.
            </span>
            <span style={{ display: 'flex', gap: 8 }}>
              <Button onClick={() => onOpenFlow(justLogged)}>Open AcuiFlow for them</Button>
              <Button variant="ghost" onClick={() => setJustLogged(null)}>Dismiss</Button>
            </span>
          </div>
        )}
      </Card>

      <Card title="Deployment Log" sub={`${sorted.length} record${sorted.length === 1 ? '' : 's'}`}>
        {sorted.length === 0 ? (
          <div style={{ fontSize: 13, color: theme.sub }}>No deployments logged yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: theme.sub, borderBottom: `1px solid ${theme.border}` }}>
                  <th style={{ padding: '6px 8px' }}>Date</th>
                  <th style={{ padding: '6px 8px' }}>Shift</th>
                  <th style={{ padding: '6px 8px' }}>Staff</th>
                  <th style={{ padding: '6px 8px' }}>Role</th>
                  <th style={{ padding: '6px 8px' }}>From</th>
                  <th style={{ padding: '6px 8px' }}>To</th>
                  <th style={{ padding: '6px 8px' }}>Hours</th>
                  <th style={{ padding: '6px 8px' }}>Reason</th>
                  <th style={{ padding: '6px 8px' }}></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((d) => (
                  <tr key={d.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <td style={{ padding: '6px 8px' }}>{d.date}</td>
                    <td style={{ padding: '6px 8px' }}>{d.shift}</td>
                    <td style={{ padding: '6px 8px' }}>{d.staffName}</td>
                    <td style={{ padding: '6px 8px' }}>{d.role || '—'}</td>
                    <td style={{ padding: '6px 8px' }}>{locName(locations, d.fromLocId)}</td>
                    <td style={{ padding: '6px 8px' }}>{locName(locations, d.toLocId)}</td>
                    <td style={{ padding: '6px 8px' }}>{d.hours ?? '—'}</td>
                    <td style={{ padding: '6px 8px' }}>{d.reason || '—'}</td>
                    <td style={{ padding: '6px 8px' }}>
                      {onRemove && <Button variant="danger" onClick={() => remove(d.id)}>Remove</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
