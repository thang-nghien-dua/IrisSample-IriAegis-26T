import { Buffer } from 'node:buffer'

// Test fixture only: ảnh JPEG một màu, không có dữ liệu khuôn mặt thật.
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD2aiiimc4UUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQB//9k=', 'base64')
export function initFaceRequests(state) {
  Object.assign(state, {
    studentFace: { registered: false, pending: false, needs_update: false },
    faceRequests: [], faceRequestError: null, faceDecisionFailure: null,
    facePhotoError: null, faceListError: null, facePhotoTokens: [],
  })
}

export function handleFaceRequestFixture({ state, route, path, method, body, reply, token }) {
  const error = (status, code, message, details) => reply({ error: { code, message, ...(details ? { details } : {}) } }, status)
  if (path === '/student/me/face' && method === 'GET') {
    if (token !== 'Bearer student-access') return error(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.')
    return reply(state.studentFace)
  }
  if (path === '/student/me/face-request' && method === 'POST') {
    if (token !== 'Bearer student-access' || !state.student) return error(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.')
    if (state.faceRequestError) {
      const { status, code, message, details } = state.faceRequestError
      return error(status, code, message, details)
    }
    if (state.studentFace.registered && !state.studentFace.needs_update) return error(409, 'FACE_ALREADY_REGISTERED', 'Đã đăng ký')
    if (!body?.photo || Object.keys(body).length !== 1) return error(422, 'INVALID_IMAGE', 'Chỉ nhận JPEG.')
    const { student_id, full_name } = state.student
    state.faceRequests = state.faceRequests.filter(row => row.student_id !== student_id)
    state.faceRequests.push({
      request_id: `mock-request-${state.writes.filter(row => row.path === path).length}`,
      student_id, full_name, requested_at: '2027-01-02T07:00:00Z',
      has_reference_photo: state.studentFace.needs_update, replaces_existing: state.studentFace.needs_update,
    })
    state.studentFace.pending = true
    return reply({ pending: true }, 202)
  }
  const match = path.match(/^\/subjects\/([^/]+)\/face-requests(?:\/(decision|([^/]+)\/photo))?$/)
  if (!match) return null
  const subjectId = decodeURIComponent(match[1])
  const subject = state.subjects.find(row => row.subject_id === subjectId)
  if (!subject) return error(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.')
  if (!token || token === 'Bearer student-access' || !(state.actor.role === 'SUPER_ADMIN' || state.actor.admin_id === subject.instructor_id)) {
    return error(403, 'FORBIDDEN', 'Bạn không có quyền xem yêu cầu của môn này.')
  }
  const items = state.faceRequests.filter(row => state.memberships.get(subjectId)?.has(row.student_id))
  if (!match[2] && method === 'GET') {
    if (state.faceListError) return error(503, 'QR_UNAVAILABLE', 'Máy chủ chưa khả dụng.')
    return reply({ items })
  }
  if (match[3] && method === 'GET') {
    if (state.facePhotoError) return error(503, 'QR_UNAVAILABLE', 'Không tải được ảnh.')
    if (!items.some(row => row.request_id === decodeURIComponent(match[3]))) return error(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu.')
    state.facePhotoTokens.push(token)
    return route.fulfill({ contentType: 'image/jpeg', headers: { 'Cache-Control': 'no-store' }, body: jpeg })
  }
  if (match[2] === 'decision' && method === 'POST') {
    const result = { approved: [], rejected: [], failed: [] }
    for (const [action, ids] of [['approved', body.approve || []], ['rejected', body.reject || []]]) {
      for (const requestId of ids) {
        const row = items.find(row => row.request_id === requestId)
        if (!row) { result.failed.push({ student_id: null, reason: 'NOT_FOUND' }); continue }
        if (state.faceDecisionFailure) { result.failed.push({ student_id: row.student_id, reason: state.faceDecisionFailure }); continue }
        result[action].push(requestId)
        state.faceRequests = state.faceRequests.filter(item => item.request_id !== requestId)
        state.studentFace.pending = false
        if (action === 'approved') { state.studentFace.registered = true; state.studentFace.needs_update = false }
      }
    }
    return reply(result)
  }
  return error(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu.')
}

export const FACE_REQUEST_OPERATIONS = [
  'GET /student/me/face',
  'POST /student/me/face-request',
  'GET /subjects/{subject_id}/face-requests',
  'GET /subjects/{subject_id}/face-requests/{request_id}/photo',
  'POST /subjects/{subject_id}/face-requests/decision',
]
