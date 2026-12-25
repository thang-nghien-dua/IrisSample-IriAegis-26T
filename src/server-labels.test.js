import test from 'node:test'
import assert from 'node:assert/strict'
import { lessonsOn, roleLabel, timeSlotLabel } from './server/labels.js'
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

test('danh sách mã ghi danh nhận nhiều kiểu ngăn cách và lọc trùng', () => {
  assert.deepEqual(parseStudentIds(' SV1\r\nSV2, SV3;SV1\n\n'), { ids: ['SV1', 'SV2', 'SV3'], duplicates: 1 })
  assert.deepEqual(parseStudentIds(''), { ids: [], duplicates: 0 })
})

test('tổng số dòng CSV đếm mỗi dòng lỗi một lần', () => {
  const rows = [{ student_id: 'A', full_name: 'Nguyễn An' }, { student_id: '', full_name: '' }, { student_id: 'A', full_name: 'Trần Bình' }]
  const result = importSummary('students', rows)
  assert.deepEqual([result.total, result.valid, result.invalid], [3, 1, 2])
  assert.equal(result.problems.length, 3)
})
