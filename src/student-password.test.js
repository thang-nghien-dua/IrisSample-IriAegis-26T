import test from 'node:test'
import assert from 'node:assert/strict'
import { mustChangePassword, studentPasswordBody, studentPasswordFailure, studentPasswordProblem } from './server/student/password.js'

test('đổi mật khẩu sinh viên: kiểm tra trước khi gửi', () => {
  assert.equal(studentPasswordProblem('', 'matkhau1', 'matkhau1'), 'Nhập mật khẩu hiện tại.')
  assert.match(studentPasswordProblem('cu', '12345', '12345'), /ít nhất 6/)
  assert.match(studentPasswordProblem('cu', ' matkhau1', ' matkhau1'), /khoảng trắng/)
  assert.match(studentPasswordProblem('cu', 'a'.repeat(129), 'a'.repeat(129)), /tối đa 128/)
  assert.match(studentPasswordProblem('matkhau1', 'matkhau1', 'matkhau1'), /khác mật khẩu hiện tại/)
  assert.match(studentPasswordProblem('cu', 'matkhau1', 'matkhau2'), /chưa giống nhau/)
  assert.equal(studentPasswordProblem('cu', 'mat khau 1', 'mat khau 1'), '')
})

test('đổi mật khẩu sinh viên: chỉ gửi hai trường server nhận', () => {
  assert.deepEqual(studentPasswordBody('cu', 'moi123'), { old_password: 'cu', new_password: 'moi123' })
})

test('đổi mật khẩu sinh viên: câu báo lỗi theo mã của server', () => {
  assert.equal(studentPasswordFailure({ code: 'INVALID_OLD_PASSWORD', message: 'x' }), 'Mật khẩu hiện tại không đúng.')
  assert.match(studentPasswordFailure({ code: 'SAME_PASSWORD' }), /khác mật khẩu hiện tại/)
  assert.match(studentPasswordFailure({ code: 'VALIDATION_ERROR' }), /6 đến 128/)
  assert.equal(studentPasswordFailure({ code: 'TIMEOUT', message: 'Server phản hồi quá lâu.' }), 'Server phản hồi quá lâu.')
})

test('đổi mật khẩu sinh viên: cờ mật khẩu tạm ưu tiên GET /student/me', () => {
  assert.equal(mustChangePassword({ student: { must_change_password: false } }, { must_change_password: true }), false)
  assert.equal(mustChangePassword(null, { must_change_password: true }), true)
  assert.equal(mustChangePassword(null, {}), false)
})
