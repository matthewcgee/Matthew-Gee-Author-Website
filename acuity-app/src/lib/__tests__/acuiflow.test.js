import { describe, it, expect } from 'vitest'
import {
  DEFAULT_CONFIG, DEMO_UNITS, FLOOR_CHECK_TTL_MS, FLOW_THRESHOLDS, assessUnit, demoFlowState, emptyUnitState,
  flowActions, flowThresholds, sanitizeFlowState, validateFlowThresholds, zonesFor,
} from '../acuiflow.js'
import { deploymentFor, flowRoleFor, flowTypeFor, flowUnits, uaiByUnit } from '../acuiflowApp.js'
import {
  SHIPPED_POINTS, activeCalibration, calibratedFlowThresholds, calibrationState, diffCalibrations, proposeCalibration,
} from '../calibration.js'

const MIN = 60 * 1000
const AT_10AM = new Date(2026, 11, 12, 10, 0).getTime()
const maple = DEMO_UNITS[0] // adult, capacity 20
const ADMIN = { actor: 'Admin One', role: 'admin', reason: 'Our adult units run longer groups in winter', reviewers: ['Maple charge RN'] }

// A unit with every zone covered and a full program, so it starts GREEN.
function calmUnit() {
  let s = { units: {} }
  for (const z of zonesFor(maple)) s = flowActions.assignZone(s, maple.id, z, 'BHT', AT_10AM)
  for (const [time, type] of [['10:00', 'Coping skills'], ['11:00', 'Recreation'], ['12:00', 'Art'], ['13:00', 'Goals group'],
    ['14:00', 'Music'], ['15:00', 'Exercise'], ['16:00', 'Mindfulness'], ['17:00', 'Psychoeducation'], ['18:00', 'Art'], ['19:00', 'Recreation'], ['20:00', 'Wrap-up group']]) {
    s = flowActions.addGroup(s, maple.id, { time, type, lead: 'BHT' }, AT_10AM)
  }
  return s
}
const assess = (s, now = AT_10AM, uai = {}, config = DEFAULT_CONFIG) => assessUnit(maple, s.units[maple.id], config, now, uai)
const groupAt = (s, time) => s.units[maple.id].groups.find((g) => g.time === time)

describe('AcuiFlow status engine', () => {
  it('starts GREEN when the day is covered', () => {
    const r = assess(calmUnit())
    expect(r.status).toBe('GREEN')
    expect(r.signals).toEqual([])
    expect(r.asks).toEqual([])
  })

  it('turns a group that is not running into a YELLOW gap, and two into RED', () => {
    let s = calmUnit()
    s = flowActions.updateGroup(s, maple.id, groupAt(s, '11:00').id, { status: 'not_running' }, AT_10AM)
    let r = assess(s)
    expect(r.signals.find((x) => x.id === 'program-gap').level).toBe('YELLOW')
    expect(r.asks.some((a) => a.text.startsWith('Help cover Recreation at 11:00 AM'))).toBe(true)
    s = flowActions.updateGroup(s, maple.id, groupAt(s, '12:00').id, { status: 'not_running' }, AT_10AM)
    r = assess(s)
    expect(r.signals.find((x) => x.id === 'program-gap').level).toBe('RED')
    expect(r.status).toBe('RED')
  })

  it('clears the gap once a backup activity fills it', () => {
    let s = calmUnit()
    const id = groupAt(s, '11:00').id
    s = flowActions.updateGroup(s, maple.id, id, { status: 'not_running' }, AT_10AM)
    s = flowActions.updateGroup(s, maple.id, id, { backup: 'Walk and talk' }, AT_10AM)
    expect(assess(s).status).toBe('GREEN')
  })

  it('only counts gaps inside the look-ahead window', () => {
    let s = calmUnit()
    s = flowActions.updateGroup(s, maple.id, groupAt(s, '17:00').id, { status: 'not_running' }, AT_10AM)
    expect(assess(s).signals.find((x) => x.id === 'program-gap')).toBeUndefined()
  })

  it('flags a group later today with no lead', () => {
    let s = calmUnit()
    s = flowActions.updateGroup(s, maple.id, groupAt(s, '15:00').id, { lead: '' }, AT_10AM)
    const r = assess(s)
    expect(r.signals.find((x) => x.id === 'no-lead').level).toBe('YELLOW')
    expect(r.asks.some((a) => a.text === 'Name a lead for Exercise at 3:00 PM')).toBe(true)
  })

  it('flags an open stretch of an hour or more with nothing planned', () => {
    let s = calmUnit()
    for (const t of ['13:00', '14:00']) s = flowActions.removeGroup(s, maple.id, groupAt(s, t).id, AT_10AM)
    const r = assess(s)
    expect(r.signals.find((x) => x.id === 'open-stretch').label).toBe('1:00 PM to 3:00 PM has nothing planned')
  })

  it('counts admissions in the last 8 hours: 3 YELLOW, 5 RED', () => {
    let s = calmUnit()
    // Logged in time order, as they happen.
    for (let i = 3; i > 0; i--) s = flowActions.logAdmission(s, maple.id, AT_10AM - i * 60 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'admissions').level).toBe('YELLOW')
    for (let i = 0; i < 2; i++) s = flowActions.logAdmission(s, maple.id, AT_10AM - 10 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'admissions').level).toBe('RED')
    // Older than 8 hours does not count.
    let old = calmUnit()
    for (let i = 0; i < 5; i++) old = flowActions.logAdmission(old, maple.id, AT_10AM - 9 * 60 * MIN)
    expect(assess(old).signals.find((x) => x.id === 'admissions')).toBeUndefined()
  })

  it('reads census against capacity: 90% YELLOW, at capacity RED', () => {
    let s = flowActions.setCensus(calmUnit(), maple.id, 18, AT_10AM)
    expect(assess(s).signals.find((x) => x.id === 'census').level).toBe('YELLOW')
    s = flowActions.setCensus(s, maple.id, 20, AT_10AM)
    expect(assess(s).signals.find((x) => x.id === 'census')).toMatchObject({ level: 'RED', label: 'At capacity: 20 of 20' })
  })

  it('reads anonymous floor checks from the last hour', () => {
    let s = calmUnit()
    s = flowActions.floorCheck(s, maple.id, 'tense', AT_10AM - 30 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'floor')).toBeUndefined()
    s = flowActions.floorCheck(s, maple.id, 'tense', AT_10AM - 5 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'floor').level).toBe('YELLOW')
    s = flowActions.floorCheck(s, maple.id, 'escalating', AT_10AM - 1 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'floor').level).toBe('RED')
    expect(assess(s, AT_10AM + 61 * MIN).signals.find((x) => x.id === 'floor')).toBeUndefined()
  })

  it('flags a zone with nobody assigned', () => {
    const s = flowActions.assignZone(calmUnit(), maple.id, 'Dayroom', '', AT_10AM)
    const r = assess(s)
    expect(r.signals.find((x) => x.id === 'zones').detail).toBe('Dayroom')
    expect(r.asks.some((a) => a.text === 'Cover the Dayroom zone: nobody is assigned')).toBe(true)
  })

  it('counts a request for a hand for 30 minutes', () => {
    const s = flowActions.askForHand(calmUnit(), maple.id, { from: 'Float tech', reason: 'Need break cover' }, AT_10AM - 10 * MIN)
    expect(assess(s).signals.find((x) => x.id === 'help').level).toBe('YELLOW')
    expect(assess(s, AT_10AM + 25 * MIN).signals.find((x) => x.id === 'help')).toBeUndefined()
  })

  it('adds the Acuitas zone as one signal and turns the lever into an ask', () => {
    const r = assess(calmUnit(), AT_10AM, { maple: { stage: 'RED', lever: 2 } })
    expect(r.status).toBe('RED')
    expect(r.asks.find((a) => a.id === 'acuitas').text).toBe('Send 2 staff to bring Maple back to GREEN')
    expect(assess(calmUnit(), AT_10AM, { maple: { stage: 'GREEN', lever: 0 } }).status).toBe('GREEN')
  })

  it('makes four YELLOW signals together RED', () => {
    let s = calmUnit()
    s = flowActions.setCensus(s, maple.id, 18, AT_10AM) // 1
    s = flowActions.assignZone(s, maple.id, 'Dayroom', '', AT_10AM) // 2
    s = flowActions.askForHand(s, maple.id, { from: 'BHT', reason: 'Need break cover' }, AT_10AM) // 3
    expect(assess(s).status).toBe('YELLOW')
    s = flowActions.updateGroup(s, maple.id, groupAt(s, '16:00').id, { lead: '' }, AT_10AM) // 4
    expect(assess(s).signals.every((x) => x.level === 'YELLOW')).toBe(true)
    expect(assess(s).status).toBe('RED')
  })

  it('shows "help on the way" once a leader takes an ask', () => {
    let s = flowActions.askForHand(calmUnit(), maple.id, { from: 'Float tech', reason: 'Need break cover' }, AT_10AM)
    const askId = assess(s).asks[0].id
    s = flowActions.takeAsk(s, maple.id, askId, 'House supervisor', AT_10AM + 2 * MIN)
    const r = assess(s, AT_10AM + 3 * MIN)
    expect(r.asks[0].taken).toMatchObject({ by: 'House supervisor' })
    expect(r.helpOnTheWay).toMatchObject({ by: 'House supervisor' })
  })

  it('uses calibrated thresholds', () => {
    const s = flowActions.setCensus(calmUnit(), maple.id, 18, AT_10AM)
    const config = { ...DEFAULT_CONFIG, thresholds: { ...FLOW_THRESHOLDS, censusYellowPct: 95 } }
    expect(assess(s, AT_10AM, {}, config).status).toBe('GREEN')
  })
})

describe('AcuiFlow guardrails', () => {
  it('drops any field that is not part of AcuiFlow, so patient details are never kept', () => {
    const raw = {
      day: '2026-12-12', patientName: 'X',
      units: {
        maple: {
          census: 12, rooms: ['101'], diagnosis: 'x',
          groups: [{ id: 'g1', time: '11:00', type: 'Art', lead: 'BHT', status: 'planned', attendance: ['A'], notes: 'x' }],
          checks: [{ at: AT_10AM, level: 'tense', who: 'Jane' }],
          requests: [{ id: 'r1', at: AT_10AM, from: 'BHT', reason: 'Need break cover', patient: 'A' }],
          zones: { Dayroom: 'BHT', 'Room 101': 'BHT' },
        },
      },
    }
    const s = sanitizeFlowState(raw, AT_10AM)
    const text = JSON.stringify(s)
    for (const word of ['patientName', 'rooms', 'diagnosis', 'attendance', 'notes', 'who', 'patient', 'Room 101']) expect(text).not.toContain(word)
    expect(s.units.maple.groups[0]).toEqual({ id: 'g1', time: '11:00', type: 'Art', lead: 'BHT', status: 'planned', backup: null })
  })

  it('keeps only role labels where people are named', () => {
    let s = flowActions.assignZone({ units: {} }, maple.id, 'Dayroom', 'Jane Doe 555-0100', AT_10AM)
    expect(s.units.maple.zones.Dayroom).toBeUndefined()
    s = flowActions.askForHand(s, maple.id, { from: 'Float tech', reason: 'Need break cover' }, AT_10AM)
    expect(s.units.maple.requests[0].from).toBe('Float tech')
    s = flowActions.askForHand(s, maple.id, { from: 'Room 12', reason: 'Need break cover' }, AT_10AM)
    expect(s.units.maple.requests[1].from).toBe('Staff')
  })

  it('expires floor checks after 4 hours', () => {
    const s = flowActions.floorCheck({ units: {} }, maple.id, 'calm', AT_10AM)
    expect(sanitizeFlowState(s, AT_10AM + FLOOR_CHECK_TTL_MS - MIN).units.maple.checks).toHaveLength(1)
    expect(sanitizeFlowState(s, AT_10AM + FLOOR_CHECK_TTL_MS + MIN).units.maple.checks).toHaveLength(0)
  })

  it('clears zone assignments and the program each day, and keeps counts', () => {
    let s = flowActions.setCensus(calmUnit(), maple.id, 14, AT_10AM)
    const tomorrow = new Date(2026, 11, 13, 7, 0).getTime()
    s = sanitizeFlowState(s, tomorrow)
    expect(s.units.maple.zones).toEqual({})
    expect(s.units.maple.groups).toEqual([])
    expect(s.units.maple.census).toBe(14)
  })

  it('reads a broken or empty document as a fresh day', () => {
    expect(sanitizeFlowState('not json', AT_10AM).units).toEqual({})
    expect(sanitizeFlowState(null, AT_10AM).units).toEqual({})
  })

  it('builds a demo day with one unit in each zone', () => {
    const s = demoFlowState(DEMO_UNITS, AT_10AM)
    const stages = DEMO_UNITS.map((u) => assessUnit(u, s.units[u.id], DEFAULT_CONFIG, AT_10AM, {}).status)
    expect(stages).toEqual(['RED', 'YELLOW', 'GREEN'])
  })
})

describe('AcuiFlow thresholds in the governed calibration', () => {
  it('ships with the AcuiFlow thresholds in v1', () => {
    expect(activeCalibration(calibrationState(null)).flow).toEqual(FLOW_THRESHOLDS)
    expect(validateFlowThresholds(FLOW_THRESHOLDS)).toEqual([])
  })

  it('lets an Administrator change them, with a reason, as a new version', () => {
    const r = proposeCalibration(calibrationState(null), { flow: { ...FLOW_THRESHOLDS, admissionsYellow: 4 } }, ADMIN)
    expect(r.ok).toBe(true)
    expect(calibratedFlowThresholds(r.version).admissionsYellow).toBe(4)
    expect(r.audit.detail.changes).toEqual([{ field: 'flow.admissionsYellow', label: 'AcuiFlow: Admissions for YELLOW', from: 3, to: 4 }])
  })

  it('refuses anyone but an Administrator, out-of-range values and YELLOW at or above RED', () => {
    const state = calibrationState(null)
    expect(proposeCalibration(state, { flow: { ...FLOW_THRESHOLDS, admissionsYellow: 4 } }, { ...ADMIN, role: 'supervisor' }).ok).toBe(false)
    const bad = proposeCalibration(state, { flow: { ...FLOW_THRESHOLDS, censusYellowPct: 100, censusRedPct: 100, floorWindowMin: 5 } }, ADMIN)
    expect(bad.ok).toBe(false)
    expect(bad.errors.join(' ')).toMatch(/Census for YELLOW must be below census for red/)
    expect(bad.errors.join(' ')).toMatch(/Floor check window must be between 15 and 240/)
    expect(proposeCalibration(state, { flow: { patientCount: 3 } }, ADMIN).errors).toContain('"patientCount" is not an AcuiFlow threshold.')
  })

  it('reads versions saved before AcuiFlow as its shipped thresholds', () => {
    const legacy = { version: 2, points: { ...SHIPPED_POINTS }, zones: activeCalibration(calibrationState(null)).zones, responses: activeCalibration(calibrationState(null)).responses }
    expect(calibratedFlowThresholds(legacy)).toEqual(FLOW_THRESHOLDS)
    expect(diffCalibrations(legacy, activeCalibration(calibrationState(null)))).toEqual([])
    expect(flowThresholds({ censusRedPct: '' })).toEqual(FLOW_THRESHOLDS)
  })
})

describe('AcuiFlow inside Acuitas', () => {
  const locations = [
    { id: 'a', name: 'North Adult', type: 'inpatient', censusCap: 18 },
    { id: 'b', name: 'Adolescent Unit', type: 'inpatient', censusCap: 12 },
    { id: 'ed', name: 'Emergency Department', type: 'ed', censusCap: null },
  ]

  it('passes inpatient units, with capacity from the census cap', () => {
    expect(flowUnits(locations, { a: 16 })).toEqual([
      { id: 'a', name: 'North Adult', type: 'adult', capacity: 16 },
      { id: 'b', name: 'Adolescent Unit', type: 'youth', capacity: 12 },
    ])
    expect(flowTypeFor({ name: 'Riverside', flowType: 'community' })).toBe('community')
  })

  it('passes today\'s Acuitas zone and the staff needed to return to GREEN', () => {
    const now = Date.now()
    const day = new Date(now).toISOString().slice(0, 10)
    const entries = [
      { id: 'e1', locId: 'a', date: day, shift: 'AM', points: 12, staff: 4, oneToOne: 0, createdAt: 1 }, // 3.0 RED
      { id: 'e2', locId: 'b', date: day, shift: 'AM', points: 4, staff: 4, createdAt: 1 }, // 1.0 GREEN
    ]
    const th = { inpatient: { greenMax: 1.5, yellowMax: 2.5 }, ed: { greenMax: 24, yellowMax: 40 } }
    const out = uaiByUnit(locations, entries, th, now)
    expect(out.a).toEqual({ stage: 'RED', lever: 4 })
    expect(out.b).toEqual({ stage: 'GREEN', lever: 0 })
    expect(out.ed).toBeUndefined()
  })

  it('maps Acuitas roles to AcuiFlow views', () => {
    expect(flowRoleFor('staff')).toEqual({ role: 'staff', readOnly: false })
    expect(flowRoleFor('charge')).toEqual({ role: 'charge', readOnly: false })
    expect(flowRoleFor('supervisor')).toEqual({ role: 'leader', readOnly: false })
    expect(flowRoleFor('admin')).toEqual({ role: 'leader', readOnly: false })
    expect(flowRoleFor('viewer')).toEqual({ role: 'leader', readOnly: true })
  })

  it('finds the unit a signed-in staff member was deployed to today', () => {
    const now = Date.now()
    const day = new Date(now).toISOString().slice(0, 10)
    const deployments = [
      { id: 'd1', date: day, staffName: 'Sam Rivers', role: 'Float tech', toLocId: 'a', createdAt: 1 },
      { id: 'd2', date: day, staffName: 'sam rivers', role: 'BHT', toLocId: 'b', createdAt: 2 },
    ]
    expect(deploymentFor({ name: 'Sam Rivers' }, deployments, now)).toEqual({ unitId: 'b', staffLabel: 'BHT' })
    expect(deploymentFor({ name: 'Someone Else' }, deployments, now)).toBe(null)
  })

  it('starts each unit empty', () => {
    expect(emptyUnitState()).toEqual({ census: null, admissions: [], groups: [], zones: {}, checks: [], requests: [], taken: {} })
  })
})
