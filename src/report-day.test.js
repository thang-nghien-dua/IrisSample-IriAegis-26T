import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyReportRows } from './server/report-day.js'

test('báo cáo theo ngày giữ cả sinh viên chưa điểm danh', () => {
  const students = [{ student_id: 'SV1', full_name: 'Nguyễn An' }, { student_id: 'SV2', full_name: 'Trần Bình' }]
  const receipts = [{ checkin_id: 7, student_id: 'SV1', checkin_time: '08:15:00' }]
  const rows = dailyReportRows(students, receipts, 'MH1', '2026-12-27')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].student_name, 'Nguyễn An')
  assert.equal(rows[0].checkin_id, 7)
  assert.equal(rows[0].checkin_time, '08:15:00')
  assert.equal(rows[1].checkin_id, undefined)
  assert.equal(rows[1].checkin_date, '2026-12-27')
  assert.equal(rows[1].subject_id, 'MH1')
})

test('báo cáo không đếm trùng sinh viên khi có nhiều lượt', () => {
  const rows = dailyReportRows([{ student_id: 'SV1' }], [
    { student_id: 'SV1', checkin_id: 1, student_name: 'An' },
    { student_id: 'SV1', checkin_id: 2 },
  ], 'MH1', '2026-12-27')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].student_name, 'An')
  assert.equal(rows[0].checkin_id, 1)
})
