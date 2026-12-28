import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyReportRows, reportStatusLabel, sessionFinished } from './server/report-day.js'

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


test('trạng thái vắng chỉ xuất hiện sau giờ kết thúc của buổi hợp lệ', () => {
  const subject = { time_slot: 'Thứ 2 - 07:30 đến 09:30', semester_start_date: '2026-09-01', semester_end_date: '2027-01-15' }
  const students = [{ student_id: 'SV1', full_name: 'Nguyễn An' }, { student_id: 'SV2', full_name: 'Trần Bình' }]
  const receipts = [{ checkin_id: 1, student_id: 'SV1', checkin_time: '07:45:00' }]
  const before = dailyReportRows(students, receipts, 'MH1', '2026-12-28', subject, Date.parse('2026-12-28T09:29:59+07:00'))
  const after = dailyReportRows(students, receipts, 'MH1', '2026-12-28', subject, Date.parse('2026-12-28T09:30:00+07:00'))
  assert.deepEqual(before.map(row => row.status), ['present', 'pending'])
  assert.deepEqual(after.map(row => row.status), ['present', 'absent'])
  assert.equal(sessionFinished(subject, '2026-12-29', Date.parse('2027-01-01T00:00:00+07:00')), false)
  assert.equal(sessionFinished({ ...subject, time_slot: '' }, '2026-12-28'), false)
  assert.equal(sessionFinished(subject, '2027-02-01'), false)
  assert.equal(sessionFinished(subject, '2026-02-31'), false)
})

test('báo cáo theo ngày giữ lượt của sinh viên đã hủy ghi danh', () => {
  const rows = dailyReportRows([{ student_id: 'SV1', full_name: 'Nguyễn An' }], [
    { student_id: 'SV9', checkin_id: 9, student_name: 'Lê Chi', checkin_time: '08:00:00' },
    { student_id: 'SV9', checkin_id: 10 },
  ], 'MH1', '2026-12-27')
  assert.deepEqual(rows.map(row => [row.student_id, row.student_name, row.checkin_id, reportStatusLabel(row)]), [
    ['SV1', 'Nguyễn An', undefined, 'Chưa điểm danh'],
    ['SV9', 'Lê Chi', 9, 'Có mặt (ngoài danh sách lớp)'],
  ])
})
