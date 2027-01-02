import test from 'node:test'
import assert from 'node:assert/strict'
import { isLocalAddress, qrLink, qrSessionFailure, readQrCode, studentQrFailure } from './server/qr.js'

const code = `IRIQR1.${'a'.repeat(32)}.119000000.${'b'.repeat(64)}`

test('QR: đường dẫn bọc mã đọc lại đúng mã; nhận cả mã trần của ứng dụng Android', () => {
  const link = qrLink(code, { origin: 'https://web.test', pathname: '/' })
  assert.equal(link, `https://web.test/#/app/qr?code=${code}`)
  assert.equal(readQrCode(link), code)
  assert.equal(readQrCode(code), code)
})
test('QR: mã lạ, thiếu hoặc thừa ký tự không được gửi lên server', () => {
  for (const text of ['', null, 'https://web.test/', code.slice(0, -1), code + 'b', code.replace('IRIQR1', 'IRIQR2')]) assert.equal(readQrCode(text), '')
})
test('QR: nhận ra địa chỉ chỉ mở được trên máy giảng viên', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.equal(isLocalAddress(host), true)
  for (const host of ['web.test', '192.168.1.5', 'localhost.web.test']) assert.equal(isLocalAddress(host), false)
})
test('QR giảng viên: lỗi mạng và 5xx tự thử lại, ngoài giờ hoặc đã đóng thì dừng', () => {
  for (const status of [0, 502, 503]) assert.equal(qrSessionFailure({ status }).retry, true)
  const closed = qrSessionFailure({ status: 409, code: 'NOT_CLASS_TIME', message: 'Not class time' })
  assert.equal(closed.retry, false); assert.match(closed.message, /15 phút/)
})
test('QR sinh viên: còn vé thì quét lại mặt, hết vé hoặc hết lượt thì quay về quét mã', () => {
  const fail = (code, status, details) => studentQrFailure({ code, status, details, message: 'English' })
  assert.deepEqual(fail('FACE_NOT_MATCHED', 422, { attempts_left: 2 }), { retryFace: true, message: 'Khuôn mặt không khớp với tài khoản. Còn 2 lần thử.' })
  assert.equal(fail('FACE_NOT_MATCHED', 422, { attempts_left: 0 }).retryFace, false)
  assert.match(fail('FACE_QUALITY_FAILED', 422, { reason: 'MASK_DETECTED' }).message, /khẩu trang/)
  assert.equal(fail('FACE_SERVICE_ERROR', 503).retryFace, true)
  for (const code of ['TICKET_EXPIRED', 'NOT_ENROLLED', 'NOT_CLASS_TIME', 'CHECKIN_CANCELLED', 'TOO_MANY_ATTEMPTS', 'QR_EXPIRED']) {
    const failure = fail(code, 410); assert.equal(failure.retryFace, false); assert.doesNotMatch(failure.message, /English/)
  }
})
