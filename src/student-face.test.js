import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient, ApiError } from './server/client.js'
import { requestErrors, responseErrors } from '../scripts/openapi-contract.mjs'
import {
  STUDENT_FACE_PATH, STUDENT_FACE_REQUEST_PATH, MAX_FACE_PHOTO,
  studentFaceStatus, studentFaceBody, submitStudentFace, studentFaceError,
  subjectFaceRequestsPath, faceRequestPhotoPath, faceDecisionBody, readFaceDecision, readFaceRequests,
} from './server/student-face.js'

test('bốn trạng thái khuôn mặt, pending ưu tiên và không suy diễn dữ liệu thiếu', () => {
  const base = { registered: false, pending: false, needs_update: false }
  assert.equal(studentFaceStatus(base), 'new')
  assert.equal(studentFaceStatus({ ...base, registered: true }), 'registered')
  assert.equal(studentFaceStatus({ ...base, needs_update: true }), 'update')
  assert.equal(studentFaceStatus({ ...base, pending: true, needs_update: true }), 'pending')
  assert.equal(studentFaceStatus({ ...base, pending: true, registered: true }), 'pending')
  assert.equal(studentFaceStatus({ pending: 'false' }), null)
  assert.equal(studentFaceStatus(null), null)
  assert.deepEqual(responseErrors('GET', STUDENT_FACE_PATH, 200, base), [])
})

test('chỉ tạo multipart photo JPEG không quá 5 MiB, không gửi vector hoặc metadata', () => {
  const frame = new Blob(['mock'], { type: 'image/jpeg' })
  const body = studentFaceBody(frame)
  assert.deepEqual([...body.keys()], ['photo'])
  assert.equal(body.get('photo').type, 'image/jpeg')
  assert.equal(body.get('photo').name, 'face.jpg')
  assert.deepEqual(requestErrors('POST', STUDENT_FACE_REQUEST_PATH, { body: { photo: 'binary' }, multipart: true }), [])
  for (const bad of [null, new Blob(['x'], { type: 'image/png' }), new Blob([], { type: 'image/jpeg' }), new Blob([new Uint8Array(MAX_FACE_PHOTO + 1)], { type: 'image/jpeg' })]) {
    assert.throws(() => studentFaceBody(bad), /JPEG/)
  }
})

test('gửi yêu cầu gọi đúng base /api/v1, Bearer, multipart và xác nhận pending', async () => {
  const calls = []
  const api = createApiClient({ baseURL: 'https://test.invalid/api/v1', getTokens: () => ({ access_token: 'fixture-only' }), setTokens: () => {}, fetcher: async (path, options) => {
    calls.push({ path, options })
    return Response.json({ pending: true }, { status: 202 })
  } })
  assert.deepEqual(await submitStudentFace(api, new Blob(['mock'], { type: 'image/jpeg' }), undefined), { pending: true })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, 'https://test.invalid/api/v1/student/me/face-request')
  assert.equal(calls[0].options.headers.Authorization, 'Bearer fixture-only')
  assert.equal(calls[0].options.headers['Content-Type'], undefined)
  assert.equal(calls[0].options.method, 'POST')
  assert.deepEqual(responseErrors('POST', STUDENT_FACE_REQUEST_PATH, 202, { pending: true }), [])
  await assert.rejects(submitStudentFace({ request: async () => ({ pending: false }) }, new Blob(['mock'], { type: 'image/jpeg' })), /chưa xác nhận/)
})

test('các mã lỗi từ nhóm 1 hiển thị rõ, đọc details.reason và lỗi lạ', () => {
  assert.match(studentFaceError(new ApiError('', 429, 'RATE_LIMITED')), /5 lượt/)
  assert.match(studentFaceError(new ApiError('', 409, 'FACE_ALREADY_REGISTERED')), /đã được đăng ký/)
  assert.match(studentFaceError(new ApiError('', 422, 'FACE_QUALITY_FAILED', { reason: 'BLUR_DETECTED' })), /mờ/)
  assert.match(studentFaceError(new ApiError('', 422, 'FACE_QUALITY_FAILED', { reason: 'NEW_REASON' })), /NEW_REASON/)
  assert.match(studentFaceError(new ApiError('', 422, 'FACE_NOT_DETECTED')), /Không phát hiện/)
  assert.match(studentFaceError(new ApiError('', 422, 'MULTIPLE_FACES')), /nhiều khuôn mặt/)
  assert.match(studentFaceError(new ApiError('', 403, 'FORBIDDEN')), /không có quyền/)
})

test('endpoint môn và ảnh được encode; blob qua client Bearer, không có token trong URL', async () => {
  const url = faceRequestPhotoPath('A/B', 'X & Y')
  assert.equal(subjectFaceRequestsPath('A/B'), '/subjects/A%2FB/face-requests')
  assert.equal(url, '/subjects/A%2FB/face-requests/X%20%26%20Y/photo')
  let call
  const api = createApiClient({ baseURL: 'https://test.invalid/api/v1', getTokens: () => ({ access_token: 'mock-token' }), setTokens: () => {}, fetcher: async (path, options) => {
    call = { path, options }
    return new Response(new Blob(['mock-jpeg'], { type: 'image/jpeg' }), { headers: { 'Content-Type': 'image/jpeg' } })
  } })
  const blob = await api.request(url, { blob: true })
  assert.equal(blob.type, 'image/jpeg')
  assert.equal(call.options.headers.Authorization, 'Bearer mock-token')
  assert.ok(!call.path.includes('mock-token'))
})

test('danh sách và quyết định kiểm tra schema, HTTP 200 có failed không hiện thành công sai', () => {
  const row = { request_id: 'r1', student_id: 'sv1', full_name: 'Sinh viên mẫu', requested_at: '2027-01-02T07:00:00Z', replaces_existing: false, has_reference_photo: false }
  assert.deepEqual(readFaceRequests({ items: [row] }), [row])
  assert.deepEqual(readFaceRequests({ items: [] }), [])
  assert.equal(readFaceRequests({ items: [row, row] }), null)
  assert.deepEqual(responseErrors('GET', '/subjects/WEB301/face-requests', 200, { items: [row] }), [])
  assert.deepEqual(faceDecisionBody('r1', 'approve'), { approve: ['r1'], reject: [] })
  assert.deepEqual(faceDecisionBody('r1', 'reject'), { approve: [], reject: ['r1'] })
  assert.deepEqual(requestErrors('POST', '/subjects/WEB301/face-requests/decision', { body: faceDecisionBody('r1', 'approve') }), [])
  assert.throws(() => faceDecisionBody('', 'approve'))
  const result = { approved: ['r2'], rejected: [], failed: [{ student_id: 'sv1', reason: 'FACE_DUPLICATE' }] }
  assert.deepEqual(responseErrors('POST', '/subjects/WEB301/face-requests/decision', 200, result), [])
  assert.equal(readFaceDecision(result).tone, 'warning')
  assert.match(readFaceDecision(result).message, /sv1: Khuôn mặt đã thuộc sinh viên khác/)
  assert.equal(readFaceDecision({ approved: [], rejected: ['r1'], failed: [] }).tone, 'success')
  assert.equal(readFaceDecision({ approved: [], rejected: [], failed: [] }).tone, 'warning')
  assert.throws(() => readFaceDecision({ approved: ['r1'] }), /không đầy đủ/)
})
