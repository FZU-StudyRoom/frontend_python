import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canRenew, compactFilters, errorMessage, nextScheduleEnd, parseLocalTime, reservationType } from '../src/lib/rules.js'

test('filters preserve zero states and exclude empty values', () => {
  assert.deepEqual(compactFilters({ res_status: 0, level: 0, stu_id: '001', zone: '', remark: null, email: undefined }), { res_status: 0, level: 0, stu_id: '001' })
})
test('backend wall time uses Shanghai rather than browser local timezone', () => {
  assert.equal(parseLocalTime('2026-10-19T00:00:00').toISOString(), '2026-10-18T16:00:00.000Z')
  assert.equal(parseLocalTime('2026-10-19T00:00:00+08:00').toISOString(), '2026-10-18T16:00:00.000Z')
  assert.equal(parseLocalTime(null), null)
})
test('normal renewal honors the full three-day window and cabinet minimum', () => {
  const item = { res_type: 0, end_time: '2026-10-19T00:00:00' }
  const end = parseLocalTime(item.end_time).getTime()
  assert.equal(canRenew(item, 1, 1, end - 1), false)
  assert.equal(canRenew(item, 1, 1, end), true)
  assert.equal(canRenew(item, 1, 1, end + 3 * 86400000), true)
  assert.equal(canRenew(item, 1, 1, end + 3 * 86400000 + 1), false)
  assert.equal(canRenew(item, 0, 1, end), false)
  assert.equal(canRenew({ ...item, res_type: 1 }, 1, 0, end), true)
  assert.equal(canRenew({ ...item, end_time: null }, 1, 0, end), false)
  assert.equal(canRenew(null, 1, 0, end), false)
})
test('fixed schedule preview matches backend short and long nodes', () => {
  assert.equal(nextScheduleEnd(new Date('2026-09-02T04:00:00Z'), false), '2026-09-15')
  assert.equal(nextScheduleEnd(new Date('2026-09-02T04:00:00Z'), true), '2026-09-15')
  assert.equal(nextScheduleEnd(new Date('2026-09-16T04:00:00Z'), false), '2026-11-01')
  assert.equal(nextScheduleEnd(new Date('2026-09-16T04:00:00Z'), true), '2027-03-01')
  assert.equal(nextScheduleEnd('2027-05-02T10:00:00', false), '2027-07-15')
  assert.equal(nextScheduleEnd(null, false), '')
})
test('fixed schedule preview uses configured database nodes', () => {
  const schedule = { short_term: [[9, 20]], long_term: [[4, 1]], admin_term: [[9, 30]] }
  assert.equal(nextScheduleEnd(new Date('2026-09-02T04:00:00Z'), 0, schedule), '2026-09-20')
  assert.equal(nextScheduleEnd(new Date('2026-09-21T04:00:00Z'), 0, schedule), '2027-09-20')
  assert.equal(nextScheduleEnd(new Date('2026-09-16T04:00:00Z'), 1, schedule), '2027-04-01')
  assert.equal(nextScheduleEnd(new Date('2026-09-02T04:00:00Z'), 2, schedule), '2026-09-30')
})
test('admin yearly preview ends 9/30 and renews 10/1', () => {
  assert.equal(nextScheduleEnd(new Date('2026-09-02T04:00:00Z'), 2), '2026-09-30')
  assert.equal(nextScheduleEnd(new Date('2026-10-01T04:00:00Z'), 2), '2027-09-30')
  assert.equal(reservationType(2, false), 2)
  assert.equal(reservationType(1, false), 1)
  assert.equal(reservationType(0, true), 1)
  assert.equal(reservationType(0, false), 0)
})
test('2/29 node uses the end of February in each year', () => {
  const schedule = { short_term: [[2, 29]], long_term: [[2, 29]], admin_term: [[9, 30]] }
  assert.equal(nextScheduleEnd(new Date('2027-01-01T04:00:00Z'), 0, schedule), '2027-02-28')
  assert.equal(nextScheduleEnd(new Date('2028-01-01T04:00:00Z'), 0, schedule), '2028-02-29')
})
test('error messages handle both business errors and FastAPI validation', () => {
  assert.equal(errorMessage({ message: '等级不足' }), '等级不足')
  assert.equal(errorMessage({ detail: 'Token expired' }), 'Token expired')
  assert.equal(errorMessage({ detail: [{ loc: ['body', 'remark'], msg: 'Field required' }] }), 'remark: Field required')
  assert.equal(errorMessage(null), '请求失败，请稍后重试')
})
