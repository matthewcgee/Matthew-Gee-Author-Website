// AcuiFlow™ rules, enforced by the data service.
//
// The AcuiFlow document holds unit counts, program status, zone assignments
// by role label, anonymous floor checks and requests for a hand. It holds no
// patient information. The app only ever writes the fields below; the server
// refuses any other field, so a patient name, room, diagnosis, event,
// discharge status or attendance can't be stored here even by calling the API
// directly. Same field lists and thresholds as src/lib/acuiflow.js (a test
// checks they match).

export const FLOW_THRESHOLDS = Object.freeze({
  programWindowMin: 120, programGapYellow: 1, programGapRed: 2, openStretchMin: 60,
  admissionsWindowHours: 8, admissionsYellow: 3, admissionsRed: 5,
  censusYellowPct: 90, censusRedPct: 100,
  floorWindowMin: 60, floorTenseYellow: 2, floorEscalatingRed: 1,
  helpWindowMin: 30, yellowSignalsForRed: 4,
})

export const FLOW_LIMITS = Object.freeze({
  programWindowMin: [30, 480], programGapYellow: [1, 10], programGapRed: [1, 10], openStretchMin: [15, 240],
  admissionsWindowHours: [1, 24], admissionsYellow: [1, 30], admissionsRed: [1, 30],
  censusYellowPct: [50, 150], censusRedPct: [50, 150],
  floorWindowMin: [15, 240], floorTenseYellow: [1, 10], floorEscalatingRed: [1, 10],
  helpWindowMin: [5, 240], yellowSignalsForRed: [2, 9],
})

const ORDERED = [['programGapYellow', 'programGapRed'], ['admissionsYellow', 'admissionsRed'], ['censusYellowPct', 'censusRedPct']]

/** Problems with a calibration version's AcuiFlow thresholds; empty when valid or absent. */
export function flowThresholdProblems(flow) {
  if (flow === undefined) return []
  if (!flow || typeof flow !== 'object') return ['AcuiFlow thresholds must be an object.']
  const out = []
  for (const k of Object.keys(flow)) if (!FLOW_LIMITS[k]) out.push(`"${k}" is not an AcuiFlow threshold.`)
  for (const [k, [min, max]] of Object.entries(FLOW_LIMITS)) {
    const v = flow[k]
    if (!Number.isInteger(v) || v < min || v > max) out.push(`AcuiFlow threshold ${k} must be a whole number from ${min} to ${max}.`)
  }
  for (const [y, r] of ORDERED) if (Number.isInteger(flow[y]) && Number.isInteger(flow[r]) && !(flow[y] < flow[r])) out.push(`AcuiFlow threshold ${y} must be below ${r}.`)
  return out
}

export const FLOW_DOC_FIELDS = Object.freeze(['v', 'day', 'updatedAt', 'units'])
export const FLOW_UNIT_FIELDS = Object.freeze(['census', 'admissions', 'groups', 'zones', 'checks', 'requests', 'taken'])
export const FLOW_GROUP_FIELDS = Object.freeze(['id', 'time', 'type', 'lead', 'status', 'backup'])
export const FLOW_CHECK_FIELDS = Object.freeze(['at', 'level'])
export const FLOW_REQUEST_FIELDS = Object.freeze(['id', 'at', 'from', 'reason'])
export const FLOW_TAKEN_FIELDS = Object.freeze(['by', 'at'])
const MAX_DOC_CHARS = 200000

const extra = (obj, allowed) => Object.keys(obj || {}).filter((k) => !allowed.includes(k))
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)

/** Why an AcuiFlow record can't be stored, or null when it can. */
export function flowDocProblem(record) {
  if (!isObj(record) || typeof record.value !== 'string') return 'An AcuiFlow record holds one value: the shared document as text.'
  if (extra(record, ['value']).length) return 'An AcuiFlow record holds only its value.'
  if (record.value.length > MAX_DOC_CHARS) return 'The AcuiFlow document is too large.'
  let doc
  try { doc = JSON.parse(record.value) } catch { return 'The AcuiFlow document is not valid JSON.' }
  if (!isObj(doc)) return 'The AcuiFlow document must be an object.'
  const bad = (where, obj, allowed) => {
    const e = extra(obj, allowed)
    return e.length ? `AcuiFlow holds no patient information: "${e[0]}" is not an allowed field (${where}).` : null
  }
  let p = bad('document', doc, FLOW_DOC_FIELDS)
  if (p) return p
  if (doc.units !== undefined && !isObj(doc.units)) return 'AcuiFlow units must be an object.'
  for (const [id, u] of Object.entries(doc.units || {})) {
    if (!isObj(u)) return 'Each AcuiFlow unit must be an object.'
    if ((p = bad(`unit ${id}`, u, FLOW_UNIT_FIELDS))) return p
    if (u.census != null && !Number.isFinite(u.census)) return 'AcuiFlow census must be a number.'
    if (u.admissions && (!Array.isArray(u.admissions) || u.admissions.some((a) => !Number.isFinite(a)))) return 'AcuiFlow admissions are times only.'
    for (const g of u.groups || []) if ((p = bad('group', g, FLOW_GROUP_FIELDS))) return p
    for (const c of u.checks || []) if ((p = bad('floor check', c, FLOW_CHECK_FIELDS))) return p
    for (const r of u.requests || []) if ((p = bad('request', r, FLOW_REQUEST_FIELDS))) return p
    for (const t of Object.values(u.taken || {})) if ((p = bad('taken ask', t, FLOW_TAKEN_FIELDS))) return p
    for (const v of Object.values(u.zones || {})) if (typeof v !== 'string' || v.length > 30) return 'AcuiFlow zones are assigned by role label.'
  }
  return null
}
