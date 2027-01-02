/* global localStorage, sessionStorage, window */
import { Buffer } from 'node:buffer'
import { URL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { initFaceRequests, handleFaceRequestFixture } from './face-requests-fixture.js'
import { matchOperation, requestErrors, responseErrors } from '../../scripts/openapi-contract.mjs'

export const actor = { admin_id: 'ADM1', full_name: 'Lê Huy Hoàng', email: 'hoang@test.local', role: 'SUPER_ADMIN', is_first_login: 0 }
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==', 'base64')
// Có số 1.0 và xuống dòng: chỉ giữ nguyên khi Web tải file mà không đọc rồi ghi lại JSON.
export const BACKUP_FILE = '{\n  "format_version": "1.0",\n  "created_at": "2026-12-22T13:15:00Z",\n  "tables": { "students": [{ "face_embedding": [1.0] }] }\n}'
export const qrCode = window => `IRIQR1.${'a'.repeat(32)}.${window}.${'b'.repeat(64)}`
export async function fixture(page) {
  await page.addInitScript(() => { localStorage.setItem('aegis.api-base', window.location.origin + '/api/v1') })
  const state = { actor: { ...actor }, writes: [], seen: new Set(), violations: [], checkins: [], failAttendance: false, finishJobs: true, jobResult: null, expireNext: false,
    students: Array.from({ length: 30 }, (_, index) => ({ student_id: `SV${String(index + 1).padStart(3, '0')}`, full_name: `Sinh viên kiểm thử ${String(index + 1).padStart(2, '0')}`, email: `sv${index + 1}@test.local`, phone: '0901234567' })),
    subjects: [{ subject_id: 'WEB301', subject_name: 'Phát triển ứng dụng Web', time_slot: 'Thứ 2 (07:30 - 09:30)', instructor_id: 'ADM1', subject_status: 'ASSIGNED' }],
    admins: [{ ...actor }], backups: [], restored: [], faceVerify: null, identify: [], identifyTurn: 0, audits: [], recipients: [{ email_id: 1, subject_id: 'WEB301', email_address: 'daotao@test.local', recipient_name: 'Phòng đào tạo', is_selected: true }], memberships: new Map() }
  state.memberships.set('WEB301', new Set(state.students.map(row => row.student_id)))
  state.faceLogin = []; state.faceLoginTokens = []
  Object.assign(state, { student: null, qrErrors: {}, qrWindow: 100, qrAlready: false })
  initFaceRequests(state)
  await page.route('**/api/v1/**', async route => {
    // Group 4 uses the same version suffix under an independent proxy prefix.
    if (new URL(route.request().url()).pathname.startsWith('/liveness-api/')) return route.fallback()
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', ''), method = request.method(), multipart = request.headers()['content-type']?.includes('multipart/form-data')
    const raw = request.postData(), body = request.headers()['content-type']?.includes('json') ? request.postDataJSON() : multipart ? Object.fromEntries([...raw.matchAll(/name="([^"\r\n]+)"[^\r\n]*\r\n(?:[^\r\n]+\r\n)*\r\n([\s\S]*?)(?=\r\n--)/g)].map(match => [match[1], ['file', 'image'].includes(match[1]) || (match[1] === 'photo' && (path.startsWith('/admins/') || path === '/student/me/face-request')) ? 'binary' : match[2]])) : undefined
    const operation = matchOperation(method, path)
    if (operation) state.seen.add(`${method} ${operation.path}`)
    const errors = requestErrors(method, path, { query: url.searchParams, body, multipart })
    if (errors.length) state.violations.push(`${method} ${path}: ${errors.join('; ')}`)
    const reply = (data, status = 200) => {
      if (status < 400) { const errors = responseErrors(method, path, status, data); if (errors.length) state.violations.push(`response ${method} ${path}: ${errors.join('; ')}`) }
      return route.fulfill({ status, json: data })
    }
    if (errors.length) return reply({ error: { code: 'CONTRACT_MISMATCH', message: errors.join('; ') } }, 422)
    if (method !== 'GET') state.writes.push({ path, method, body: multipart ? raw : body, fields: multipart ? body : undefined })
    const faceResponse = handleFaceRequestFixture({ state, route, path, method, body, reply, token: request.headers().authorization })
    if (faceResponse) return faceResponse
    const pageData = items => {
      const q = url.searchParams.get('q')?.toLowerCase(), offset = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 25)
      let filtered = q ? items.filter(row => Object.values(row).join(' ').toLowerCase().includes(q)) : items
      const sort = url.searchParams.get('sort')
      if (sort) filtered = [...filtered].sort((a, b) => String(a[sort.replace(/^-/, '')] || '').localeCompare(String(b[sort.replace(/^-/, '')] || '')) * (sort.startsWith('-') ? -1 : 1))
      return { items: filtered.slice(offset, offset + limit), total: filtered.length, limit, offset }
    }
    if ((state.expireNext || state.expired) && method === 'GET' && !path.startsWith('/auth')) { state.expireNext = false; state.expired = true; return reply({ error: { code: 'INVALID_TOKEN', message: 'Token hết hạn' } }, 401) }
    if (path === '/health') return reply({ status: 'healthy' })
    // Giảng viên đã đăng ký khuôn mặt chỉ nhận token tạm, như server Nhóm 1. state.faceLogin là hàng đợi lỗi { code, message, details, status = 422 } của bước 2.
    if (path === '/auth/login' && state.actor.role === 'ADMIN' && state.actor.has_face_embedding) return reply({ requires_face_verification: true, face_verify_token: 'face-token', token_type: 'Bearer', expires_in: 300, admin: state.actor })
    if (path === '/auth/face-verify') {
      state.faceLoginTokens.push(request.headers().authorization)
      const next = state.faceLogin.shift()
      if (next) { const { status = 422, ...error } = next; return reply({ error }, status) }
      return reply({ verified: true, matched: true, status: 'MATCHED', score: .91, threshold: .4, access_token: 'access-test', refresh_token: 'refresh-test', token_type: 'Bearer', expires_in: 3600, admin: state.actor })
    }
    // state.student: tài khoản vừa đăng nhập là sinh viên, server trả `student` thay cho `admin`.
    if (path === '/auth/login' && state.student) return reply({ access_token: 'student-access', refresh_token: 'student-refresh', token_type: 'Bearer', expires_in: 3600, student: state.student })
    if (path === '/auth/login') return reply({ access_token: 'access-test', refresh_token: 'refresh-test', admin: state.actor })
    if (path === '/auth/refresh') { state.expired = false; return reply({ access_token: 'access-renewed', token_type: 'Bearer', expires_in: 3600 }) }
    if (path === '/auth/me' && state.student) return reply({ student: state.student })
    if (path === '/auth/me') return reply({ admin: state.actor })
    if (path === '/auth/logout') return reply({ message: 'Đăng xuất thành công' })
    if (path === '/auth/forgot-password') return reply({ message: 'Nếu email tồn tại, mã đã gửi.', expires_in: 120 })
    if (path === '/auth/reset-password' || path === '/auth/change-password') return reply({ message: 'Đã đổi mật khẩu' })
    if (path === '/auth/register') { const row = { ...body, admin_id: body.admin_id || 'ADM_NEW', is_first_login: 1 }; delete row.password; state.admins.push(row); return reply(row, 201) }
    if (path === '/subjects' && method === 'GET') return reply(pageData(state.subjects.filter(row => (!url.searchParams.get('status') || row.subject_status === url.searchParams.get('status')) && (!url.searchParams.get('instructor_id') || row.instructor_id === url.searchParams.get('instructor_id')))))
    if (path === '/subjects' && method === 'POST') { state.subjects.push(body); state.memberships.set(body.subject_id, new Set()); return reply(body, 201) }
    const subjectPath = path.match(/^\/subjects\/([^/]+)$/)
    if (subjectPath) {
      const id = decodeURIComponent(subjectPath[1]), row = state.subjects.find(row => row.subject_id === id)
      if (method === 'GET') return reply(row)
      if (method === 'PUT') { Object.assign(row, body); return reply(row) }
      if (method === 'DELETE') { state.subjects = state.subjects.filter(row => row !== id && row.subject_id !== id); return route.fulfill({ status: 204 }) }
    }
    const memberPath = path.match(/^\/subjects\/([^/]+)\/students(?:\/([^/]+))?$/)
    if (memberPath) {
      const id = decodeURIComponent(memberPath[1]), members = state.memberships.get(id) || new Set(); state.memberships.set(id, members)
      if (method === 'GET') return reply(pageData(state.students.filter(row => members.has(row.student_id)).map(row => ({ ...row, enrollment_status: 'Enrolled' }))))
      if (method === 'POST') { members.add(body.student_id); return reply({ ...body, subject_id: id }, 201) }
      if (method === 'DELETE') { members.delete(decodeURIComponent(memberPath[2])); return route.fulfill({ status: 204 }) }
    }
    // Điểm danh QR: state.qrErrors[path] là một lỗi { code, message, details, status }, giữ nguyên tới khi test xóa. Mã đổi sau mỗi lần tải.
    const qrError = Object.entries(state.qrErrors).find(([key]) => path.startsWith(key))?.[1]
    if (qrError) { const { status, ...error } = qrError; return reply({ error }, status) }
    if (path === '/attendance/qr/sessions' || (/^\/attendance\/qr\/sessions\/[^/]+$/.test(path) && method === 'GET')) {
      const recent = state.checkins.slice(-5).reverse().map(row => ({ student_id: row.student_id, full_name: state.students.find(item => item.student_id === row.student_id).full_name, checkin_time: row.checkin_time }))
      return reply({ qr_session_id: 'a'.repeat(32), subject_id: 'WEB301', subject_name: state.subjects[0].subject_name, code: qrCode(++state.qrWindow), refresh_in: 1, rotate_seconds: 15,
        expires_at: '2026-12-30T01:15:00Z', checked_in: state.checkins.length, enrolled: state.students.length, recent }, method === 'POST' ? 201 : 200)
    }
    if (/^\/attendance\/qr\/sessions\/[^/]+\/close$/.test(path)) return reply({ closed: true })
    if (path === '/student/me/qr-scan') return reply({ ticket: 'f'.repeat(64), ticket_seconds: 120, subject_id: 'WEB301', subject_name: state.subjects[0].subject_name, already_checked_in: state.qrAlready })
    if (path === '/student/me/qr-checkin') return reply({ status: 'created', subject_id: 'WEB301', subject_name: state.subjects[0].subject_name, checkin_date: '2026-12-30', checkin_time: '08:05:00' }, 201)
    if (path === '/audit-events') {
      const rows = state.audits.filter(row => ['action', 'result', 'actor_id'].every(key => !url.searchParams.get(key) || row[key] === url.searchParams.get(key)))
      return reply(pageData(rows))
    }
    if (path === '/students' && method === 'GET') return reply(pageData(state.students.filter(row => !url.searchParams.get('has_photo') || String(row.has_photo) === url.searchParams.get('has_photo'))))
    if (path === '/students' && method === 'POST') {
      const row = { ...body }; delete row.checkin_password; delete row.subject_id
      state.students.unshift(row); if (body.subject_id) state.memberships.get(body.subject_id)?.add(body.student_id)
      return reply(state.invitationStatus ? { status: 'created', student_id: row.student_id, student: row, invitation_status: state.invitationStatus } : row, 201)
    }
    const photoPath = path.match(/^\/students\/[^/]+\/photo$/)
    if (photoPath && method === 'GET' && state.photoError) return reply({ error: state.photoError.error }, state.photoError.status)
    if (photoPath) return method === 'GET' ? route.fulfill({ contentType: 'image/png', body: png }) : reply({ message: 'Đã lưu ảnh' })
    if (/^\/students\/[^/]+$/.test(path)) {
      const id = decodeURIComponent(path.split('/').at(-1)), row = state.students.find(row => row.student_id === id)
      if (method === 'GET') return reply({ student: row }) // This legacy detail response has no schema.
      if (method === 'PUT') { Object.assign(row, body); return reply({ student: row }) }
      if (method === 'DELETE') { state.students = state.students.filter(row => row.student_id !== id); return reply({ status: 'deleted' }) }
    }
    // Điểm danh trực tiếp: state.identify là hàng đợi mã sinh viên hoặc { code, message, details, status = 422 }.
    // Hết hàng đợi thì lần lượt từng sinh viên. Server tự lấy ngày giờ; đã có bản ghi hôm nay thì trả 200.
    if (path === '/attendance/face/identify' && method === 'POST') {
      const next = state.identify.length ? state.identify.shift() : state.students[state.identifyTurn++ % state.students.length].student_id
      if (typeof next === 'object') { const { status = 422, ...error } = next; return reply({ error }, status) }
      const student = state.students.find(row => row.student_id === next), now = new Date()
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const old = state.checkins.find(row => row.student_id === next && row.subject_id === body.subject_id && row.checkin_date === date)
      const row = old || { student_id: next, subject_id: body.subject_id, checkin_date: date, checkin_time: now.toTimeString().slice(0, 8), uuid: randomUUID(), checkin_id: state.checkins.length + 10 }
      if (!old) state.checkins.push(row)
      return reply({ status: old ? 'already_exists' : 'created', created: !old, already_checked_in: !!old, message: old ? 'Đã điểm danh trước đó.' : 'Điểm danh thành công.', student_id: next, full_name: student?.full_name ?? null, subject_id: body.subject_id, checkin_date: row.checkin_date, checkin_time: row.checkin_time, checkin: row, score: .85, threshold: .4, model: 'mbf' }, old ? 200 : 201)
    }
    if (path === '/attendance/face' && method === 'POST') {
      const row = { student_id: body.student_id, subject_id: body.subject_id, checkin_date: body.checkin_date, checkin_time: body.checkin_time, uuid: body.uuid, checkin_id: state.checkins.length + 10 }
      state.checkins.push(row); return reply({ checkin: row, created: true }, 201)
    }
    if (path === '/attendance' && method === 'POST') {
      if (state.rejectAttendance) { const reject = state.rejectAttendance; state.rejectAttendance = null; return reply({ error: reject }, 422) }
      if (state.failAttendance) { state.failAttendance = false; return reply({ error: { message: 'Server đang bận. Vui lòng thử lại.', code: 'TEMPORARY' } }, 503) }
      const row = { ...body, checkin_id: state.checkins.length + 10 }; state.checkins.push(row); return reply(row, 201)
    }
    if (path === '/attendance' || path === '/checkins') {
      const rows = state.checkins.filter(row => ['subject_id', 'student_id'].every(key => !url.searchParams.get(key) || row[key] === url.searchParams.get(key)) && (!url.searchParams.get('date') || row.checkin_date === url.searchParams.get('date')) && (!url.searchParams.get('date_from') || row.checkin_date >= url.searchParams.get('date_from')) && (!url.searchParams.get('date_to') || row.checkin_date <= url.searchParams.get('date_to')))
      return reply(pageData(rows.map(row => ({ ...row, student_name: state.students.find(s => s.student_id === row.student_id)?.full_name }))))
    }
    if (/^\/checkins\/[^/]+$/.test(path)) { state.checkins = state.checkins.filter(row => String(row.checkin_id) !== path.split('/').at(-1)); return route.fulfill({ status: 204 }) }
    if (path.endsWith('/attendance-summary')) return reply({ subject_id: path.split('/')[2], total_sessions: 1, items: [{ student_id: 'SV001', full_name: 'Sinh viên kiểm thử 01', present_count: 1, absent_count: 0, attendance_rate: 1 }] })
    if (path === '/admins') return reply(pageData(state.admins.filter(row => (state.actor.role === 'SUPER_ADMIN' || row.admin_id === state.actor.admin_id) && (!url.searchParams.get('role') || row.role === url.searchParams.get('role')))))
    const facePath = path.match(/^\/admins\/([^/]+)\/(photo|face|face\/verify)$/)
    if (facePath) {
      const row = state.admins.find(row => row.admin_id === facePath[1])
      if (facePath[2] === 'photo') return route.fulfill({ contentType: 'image/png', body: png })
      if (facePath[2] === 'face') { Object.assign(row, { has_face_embedding: true, photo_path: 'admin.png' }); return reply({ status: 'updated', admin: row }) }
      if (state.faceVerify) return reply({ error: state.faceVerify }, 422)
      return reply({ verified: true, matched: true, status: 'MATCHED', score: 0.91, threshold: 0.4, message: 'Khớp' })
    }
    if (path.startsWith('/admins/') && method !== 'GET') {
      const row = state.admins.find(row => row.admin_id === path.split('/').at(-1))
      if (method === 'DELETE') { state.admins = state.admins.filter(item => item !== row); return reply({ status: 'deleted', admin_id: row.admin_id }) }
      if (body.role === 'ADMIN' && row.role === 'SUPER_ADMIN' && state.admins.filter(item => item.role === 'SUPER_ADMIN').length === 1) return reply({ error: { code: 'LAST_SUPER_ADMIN', message: 'Không thể hạ quyền tài khoản SUPER_ADMIN hoạt động cuối cùng của hệ thống.' } }, 409)
      Object.assign(row, body); delete row.password; return reply({ status: 'updated', admin: row })
    }
    if (path === '/system/backups' && method === 'GET') return reply({ items: state.backups, backups: state.backups, total: state.backups.length })
    if (path === '/system/backups') {
      const backup = { backup_id: `bkp_20261222_13150${state.backups.length}_ab12cd`, created_at: '2026-12-22T13:15:00Z', created_by: 'ADM1', note: body.note ?? null, size_bytes: 20480, counts: { students: 30, subjects: 1, admin: 1, checkin_history: 0 } }
      state.backups.unshift(backup); return reply({ status: 'created', backup }, 201)
    }
    const backupPath = path.match(/^\/system\/backups\/([^/]+)(\/restore)?$/)
    if (backupPath || path === '/system/restore') {
      if (backupPath && method === 'GET') return route.fulfill({ contentType: 'application/json', body: BACKUP_FILE })
      if (method === 'DELETE') { state.backups = state.backups.filter(row => row.backup_id !== backupPath[1]); return reply({ status: 'deleted', backup_id: backupPath[1] }) }
      state.restored.push(backupPath?.[1] || 'file')
      return reply({ status: 'restored', result: { total_restored: 32, restored_counts: { students: 30, subjects: 1, admin: 1, checkin_history: 0 } } })
    }
    if (path.startsWith('/admins/')) return reply(state.admins.find(row => row.admin_id === path.split('/').at(-1)) || state.actor)
    const recipientPath = path.match(/^\/subjects\/([^/]+)\/email-recipients(?:\/([^/]+))?$/)
    if (recipientPath) {
      const subject = decodeURIComponent(recipientPath[1]), id = Number(recipientPath[2])
      if (method === 'GET') return reply({ items: state.recipients.filter(row => row.subject_id === subject) })
      if (method === 'POST') {
        if (state.failRecipientEmail === body.email_address) { state.failRecipientEmail = ''; return reply({ error: { code: 'TEMPORARY', message: 'Dịch vụ email tạm bận.' } }, 503) }
        if (state.recipients.some(row => row.subject_id === subject && row.email_address === body.email_address)) return reply({ error: { code: 'DUPLICATE', message: 'Email đã có trong môn.' } }, 409)
        const row = { ...body, subject_id: subject, email_id: 10 + state.recipients.length }; state.recipients.push(row); return reply(row, 201)
      }
      if (method === 'PUT') {
        if (state.failRecipientEmail === body.email_address) { state.failRecipientEmail = ''; return reply({ error: { code: 'TEMPORARY', message: 'Dịch vụ email tạm bận.' } }, 503) }
        const row = state.recipients.find(row => row.email_id === id); Object.assign(row, body); return reply(row)
      }
      if (method === 'DELETE') { state.recipients = state.recipients.filter(row => row.email_id !== id); return route.fulfill({ status: 204 }) }
    }
    if (path.endsWith('/send-report')) return reply({ job_id: 'EMAIL1' }, 202)
    if (path === '/import/csv') return reply({ job_id: 'CSV1', status: 'queued' }, 202)
    if (path.startsWith('/jobs/')) return reply({ job_id: path.split('/').at(-1), status: state.finishJobs ? 'finished' : 'queued', result: state.finishJobs ? (state.jobResult ?? { imported: 2, updated: 0, skipped: 0 }) : null })
    return reply({ error: { code: 'NOT_FOUND', message: 'Chức năng chưa triển khai trên server.' } }, 404)
  })
  return state
}
export async function pickSubject(scope, label, id) {
  await scope.getByLabel(label, { exact: false }).fill(id)
  await scope.getByRole('option').filter({ hasText: id }).click()
}
// Test không nói về đăng nhập: vào thẳng bằng phiên giảng viên có sẵn, khỏi chạy lại bước quét mặt.
export async function resumeSession(page) {
  await page.addInitScript(() => { sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })) })
  await page.goto('/#/app/home'); await page.reload(); await expect(page.getByRole('heading', { name: 'Môn học phụ trách' })).toBeVisible()
}
export async function login(page, identifier = 'hoang@test.local') {
  await page.goto('/#/app/login'); await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible()
  await page.getByLabel(/^Email/).fill(identifier); await page.getByLabel(/^Mật khẩu/).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Môn học phụ trách' })).toBeVisible()
}
