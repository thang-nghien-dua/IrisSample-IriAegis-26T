import test from 'node:test'
import assert from 'node:assert/strict'
import { invitationNotice } from './server/invitation.js'
import { entityBody } from './server/contract.js'

test('thông báo tài khoản theo invitation_status, không đoán khi server không trả', () => {
  const notice = invitation_status => invitationNotice({ invitation_status }, { email: 'an@test.local' })
  assert.equal(notice('sent').tone, 'success')
  assert.match(notice('sent').children, /an@test\.local/)
  for (const status of ['no_email', 'not_configured', 'mail_failed', 'conflict', 'failed']) assert.equal(notice(status).tone, 'warning', status)
  for (const status of ['not_configured', 'mail_failed']) assert.match(notice(status).children, /Tài khoản đã tạo/, status)
  assert.equal(notice('unknown'), null)
  assert.equal(invitationNotice({ student_id: 'SV1' }, {}), null)
})

test('thêm sinh viên không gửi mật khẩu điểm danh', () => {
  assert.equal('checkin_password' in entityBody('students', { student_id: 'SV1', full_name: 'An', checkin_password: 'x' }), false)
})
