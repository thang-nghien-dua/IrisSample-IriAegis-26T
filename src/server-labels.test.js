import test from 'node:test'
import assert from 'node:assert/strict'
import { auditAction, auditActor, auditTarget } from './server/audit.js'
import { lessonsOn, nextLessons, roleLabel, semesterState, timeSlotLabel } from './server/labels.js'
import { parseStudentIds } from './server/enrollment.js'
import { importSummary } from './server/validation.js'

test('lịch học hiển thị một dạng, lịch trống và lịch sai định dạng vẫn đọc được', () => {
  assert.equal(timeSlotLabel('Thứ 2 - 07:30 đến 09:30'), 'Thứ 2, 07:30–09:30')
  assert.equal(timeSlotLabel('Thứ 2 (7:30 - 09:30)'), 'Thứ 2, 07:30–09:30')
  assert.equal(timeSlotLabel('CN - 13:00 đến 15:00'), 'Chủ nhật, 13:00–15:00')
  for (const empty of ['', null, undefined, '  ']) assert.equal(timeSlotLabel(empty), 'Chưa có lịch học')
  assert.equal(timeSlotLabel('Sáng thứ hai'), 'Sáng thứ hai')
  assert.equal(roleLabel('SUPER_ADMIN'), 'Quản trị hệ thống')
})

test('lịch dạy hôm nay đúng thứ, trong học kỳ, xếp theo giờ', () => {
  const subjects = [
    { subject_id: 'CHIEU', time_slot: 'Thứ 6 - 13:00 đến 15:00' },
    { subject_id: 'SANG', time_slot: 'Thứ 6 (07:30 - 09:30)', semester_start_date: '25/12/2026', semester_end_date: '25/12/2026' },
    { subject_id: 'HET', time_slot: 'Thứ 6 - 07:30 đến 09:30', semester_end_date: '24/12/2026' },
    { subject_id: 'CHUA', time_slot: 'Thứ 6 - 07:30 đến 09:30', semester_start_date: '26/12/2026' },
    { subject_id: 'KHAC', time_slot: 'Thứ 2 - 07:30 đến 09:30' },
    { subject_id: 'TRONG', time_slot: null },
  ]
  assert.deepEqual(lessonsOn(subjects, new Date(2026, 11, 25, 23, 30)).map(item => item.row.subject_id), ['SANG', 'CHIEU'])
  assert.deepEqual(lessonsOn([{ subject_id: 'CN', time_slot: 'Chủ nhật - 07:30 đến 09:30' }], new Date(2026, 11, 27)).length, 1)
})

test('lịch dài chỉ hiện hai buổi sắp tới hoặc đang diễn ra', () => {
  const lessons = ['07:00-09:00', '09:00-11:00', '13:00-15:00'].map(text => ({ slot: { start: text.slice(0, 5), end: text.slice(6) } }))
  const starts = (hour, minute = 0) => nextLessons(lessons, new Date(2026, 11, 30, hour, minute)).map(item => item.slot.start)
  assert.deepEqual(starts(6), ['07:00', '09:00'])
  assert.deepEqual(starts(8, 59), ['07:00', '09:00'])
  assert.deepEqual(starts(9), ['09:00', '13:00'])
  assert.deepEqual(starts(20), ['09:00', '13:00'])
  assert.equal(nextLessons(lessons.slice(0, 1), new Date(2026, 11, 30, 20)).length, 1)
})

test('trạng thái học kỳ tính cả ngày đầu và ngày cuối', () => {
  const state = (semester_start_date, semester_end_date) => semesterState({ semester_start_date, semester_end_date }, new Date(2026, 11, 30, 23))
  assert.equal(state('30/12/2026', '30/12/2026'), 'current')
  assert.equal(state('31/12/2026', null), 'upcoming')
  assert.equal(state('01/09/2026', '29/12/2026'), 'ended')
  assert.equal(state(null, ''), 'none')
})

test('nhật ký thao tác đổi mã sang tiếng Việt, mã lạ giữ nguyên', () => {
  assert.equal(auditAction('STUDENT_UPDATE'), 'Sửa sinh viên')
  assert.equal(auditAction('MA_MOI'), 'MA_MOI')
  assert.equal(auditActor({ actor_type: 'SYSTEM', actor_id: 'x' }), 'Hệ thống')
  assert.equal(auditTarget({ target_type: 'ENROLLMENT', target_id: 'WEB301/SV1' }), 'Sinh viên SV1 · Môn WEB301')
  assert.equal(auditTarget({ target_type: 'SUBJECT', target_id: 'UNKNOWN' }), 'Môn không xác định')
})

test('danh sách mã ghi danh nhận nhiều kiểu ngăn cách và lọc trùng', () => {
  assert.deepEqual(parseStudentIds(' SV1\r\nSV2, SV3;SV1\n\n'), { ids: ['SV1', 'SV2', 'SV3'], total: 4, duplicates: 1, repeated: ['SV1'] })
  assert.deepEqual(parseStudentIds(''), { ids: [], total: 0, duplicates: 0, repeated: [] })
})

test('tổng số dòng CSV đếm mỗi dòng lỗi một lần', () => {
  const rows = [{ student_id: 'A', full_name: 'Nguyễn An' }, { student_id: '', full_name: '' }, { student_id: 'A', full_name: 'Trần Bình' }]
  const result = importSummary('students', rows)
  assert.deepEqual([result.total, result.valid, result.invalid], [3, 1, 2])
  assert.equal(result.problems.length, 3)
})
