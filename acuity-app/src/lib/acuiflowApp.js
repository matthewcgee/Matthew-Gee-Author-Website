// How Acuitas feeds AcuiFlow™: its units, each unit's current Acuitas zone
// and staffing lever, and who is looking (from their role and deployment).

import { entryStage, staffNeededForThresholds } from './model.js'
import { roleLabel } from './acuiflow.js'

// Shift entries and deployments are dated the way the rest of Acuitas dates
// them (storage.js today()), so match on that.
const entryDay = (now) => new Date(now).toISOString().slice(0, 10)

const SHIFT_ORDER = { AM: 0, PM: 1 }
const YOUTH_RE = /\b(ped|peds|pediatric|child|children|adolescent|adolescents|youth|teen|teens)\b/i

/** The unit type AcuiFlow uses for zones: an explicit flowType, else from the name. */
export function flowTypeFor(loc) {
  if (['adult', 'youth', 'community'].includes(loc?.flowType)) return loc.flowType
  return YOUTH_RE.test(loc?.name || '') ? 'youth' : 'adult'
}

/** Inpatient units in AcuiFlow's shape. EDs have no program day, so they are left out. */
export function flowUnits(locations, caps = {}) {
  return (locations || [])
    .filter((l) => l && l.type !== 'ed')
    .map((l) => ({ id: l.id, name: l.name, type: flowTypeFor(l), capacity: Number(caps?.[l.id] ?? l.censusCap) || null }))
}

/** Today's latest Acuitas reading per unit, as { stage, lever } (lever = staff needed to return to GREEN). */
export function uaiByUnit(locations, entries, thresholds, now = Date.now()) {
  const day = entryDay(now)
  const out = {}
  for (const loc of locations || []) {
    if (!loc || loc.type === 'ed') continue
    const todays = (entries || [])
      .filter((e) => e.locId === loc.id && e.date === day)
      .sort((a, b) => ((SHIFT_ORDER[a.shift] || 0) - (SHIFT_ORDER[b.shift] || 0)) || ((a.createdAt || 0) - (b.createdAt || 0)))
    const latest = todays[todays.length - 1]
    if (!latest) continue
    const stage = entryStage(latest, loc, thresholds)
    if (stage === 'NONE') continue
    const needs = staffNeededForThresholds(latest, loc, thresholds)
    out[loc.id] = { stage, lever: needs?.toGreen || 0 }
  }
  return out
}

/** AcuiFlow's view for an Acuitas role. */
export function flowRoleFor(role) {
  if (role === 'staff') return { role: 'staff', readOnly: false }
  if (role === 'charge') return { role: 'charge', readOnly: false }
  if (role === 'admin' || role === 'supervisor') return { role: 'leader', readOnly: false }
  return { role: 'leader', readOnly: true }
}

/**
 * The deployment that places a signed-in staff member today: the latest one
 * logged for someone with their name. Gives the unit and their role label.
 */
export function deploymentFor(identity, deployments, now = Date.now()) {
  const name = String(identity?.name || '').trim().toLowerCase()
  if (!name) return null
  const day = entryDay(now)
  const mine = (deployments || [])
    .filter((d) => d.date === day && String(d.staffName || '').trim().toLowerCase() === name)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  const d = mine[mine.length - 1]
  return d ? { unitId: d.toLocId, staffLabel: roleLabel(d.role) || 'Float staff' } : null
}
