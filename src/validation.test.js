import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSemesterDate, photoErrorMessage, validateEntity, validateImportRows } from './server/validation.js'

test('họ tên chỉ nhận chữ cái (BUG-SRV-003)', () => {
  assert.deepEqual(validateEntity('students', { full_name: 'Nguyễn Văn An' }), {})
  assert.deepEqual(validateEntity('students', { full_name: '  Lê   Thị  Hồng  ' }), {})
  assert.deepEqual(validateEntity('students', { full_name: "D'Angelo Trần-Văn" }), {})
  for (const name of ['Nguyen Van 123', 'An@#', 'A', '---', 'Bình!']) assert.ok(validateEntity('students', { full_name: name }).full_name, name)
})

test('số điện thoại 10 chữ số (BUG-SRV-002)', () => {
  for (const phone of ['0912345678', '0912 345 678', '+84912345678', '091-234-5678']) assert.deepEqual(validateEntity('students', { phone }), {}, phone)
  for (const phone of ['09123abc78', 'abc', '091234567', '09123456789', '1912345678']) assert.ok(validateEntity('students', { phone }).phone, phone)
})

test('email đúng định dạng (BUG-SRV-005)', () => {
  for (const email of ['sv@hkdn.edu.vn', 'a.b+c@gmail.com']) assert.deepEqual(validateEntity('students', { email }), {}, email)
  for (const email of ['abc', 'a@b', 'a@b.c', 'a b@x.com', '@x.com', 'a@.com', 'a@x..com']) assert.ok(validateEntity('students', { email }).email, email)
})

test('ngày học kỳ phải có thật, đúng khoảng năm và kết thúc sau bắt đầu (BUG-SRV-001)', () => {
  assert.ok(parseSemesterDate('29/02/2028'))
  assert.equal(parseSemesterDate('31/02/2027'), null)
  assert.equal(parseSemesterDate('2027/09/01'), null)
  assert.ok(parseSemesterDate('2027-09-01'))
  assert.deepEqual(validateEntity('courses', { semester_start_date: '01/09/2026', semester_end_date: '15/01/2027' }), {})
  assert.ok(validateEntity('courses', { semester_start_date: '31/02/2027' }).semester_start_date)
  assert.ok(validateEntity('courses', { semester_start_date: '01/09/1999' }).semester_start_date)
  assert.ok(validateEntity('courses', { semester_end_date: '01/01/2002' }).semester_end_date)
  assert.ok(validateEntity('courses', { semester_start_date: '01/09/2026', semester_end_date: '01/08/2026' }).semester_end_date)
  assert.ok(validateEntity('courses', { semester_start_date: '01/09/2026', semester_end_date: '01/09/2026' }).semester_end_date)
})

test('ô trống không bị báo lỗi định dạng', () => {
  assert.deepEqual(validateEntity('students', { full_name: '', email: '', phone: '' }), {})
  assert.deepEqual(validateEntity('courses', { semester_start_date: '', semester_end_date: undefined }), {})
})

test('CSV báo đúng số dòng có lỗi', () => {
  const problems = validateImportRows('students', [
    { student_id: 'SV1', full_name: 'Nguyễn An', phone: '0912345678', email: 'an@hkdn.edu.vn' },
    { student_id: 'SV2', full_name: 'Bình 2', phone: 'abc', email: 'sai' },
  ])
  assert.equal(problems.length, 3)
  assert.ok(problems.every(line => line.startsWith('Dòng 3 – ')))
})

test('CSV sinh viên: báo thiếu mã, thiếu tên, trùng mã trong file và tên có dấu chấm', () => {
  const problems = validateImportRows('students', [{ student_id: 'A1', full_name: 'Nguyễn An' }, { student_id: 'A1', full_name: '' }, { student_id: '', full_name: 'Trần B.' }])
  assert.equal(problems.length, 4)
  assert.match(problems[0], /Dòng 3 .* A1 trùng với dòng 2/)
  assert.match(problems.at(-1), /dấu chấm/)
})

test('thông báo lỗi ảnh từ server Nhóm 1', () => {
  assert.match(photoErrorMessage({ code: 'FACE_ALREADY_REGISTERED', details: { student_id: 'SV001' } }), /sinh viên SV001/)
  assert.match(photoErrorMessage({ code: 'FACE_ALREADY_REGISTERED', details: { student_id: null } }), /sinh viên khác/)
  assert.equal(photoErrorMessage({ code: 'INVALID_FACE_IMAGE', message: 'Face Service: Không phát hiện được khuôn mặt' }), 'Không phát hiện được khuôn mặt')
  assert.equal(photoErrorMessage({ code: 'STUDENT_CONFLICT', message: 'Đã tồn tại' }), '')
})
