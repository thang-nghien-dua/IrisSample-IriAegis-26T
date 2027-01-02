/* global document, window, sessionStorage, localStorage */
import { test, expect } from '@playwright/test'
import { fixture } from './server-fixture.js'
import { FACE_REQUEST_OPERATIONS } from './face-requests-fixture.js'
import { completeActive, fullCameraFixture, startFull } from './liveness-fixture.js'

const STUDENT = { student_id: 'SV001', full_name: 'Sinh viên kiểm thử 01', email: 'sv1@test.local', role: 'STUDENT' }
const SUBJECT = 'WEB301'
const STUDENT_PAGE = '/#/app/student/face'
const SUBJECT_PAGE = `/#/app/courses/${SUBJECT}`
const submitPath = '/student/me/face-request'
const submitButton = page => page.getByRole('button', { name: 'Gửi duyệt', exact: true })
const requests = page => page.getByRole('table', { name: 'Yêu cầu đăng ký khuôn mặt đang chờ' })
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

function seedPending(state) {
  state.studentFace.pending = true
  state.faceRequests.push({
    request_id: 'mock-request-seed', student_id: STUDENT.student_id, full_name: STUDENT.full_name,
    requested_at: '2027-01-02T07:00:00Z', replaces_existing: false, has_reference_photo: false,
  })
}

async function studentLogin(page, state) {
  state.student = STUDENT
  await page.goto(STUDENT_PAGE)
  await page.getByLabel(/^Email/).fill(STUDENT.email)
  await page.getByLabel(/^Mật khẩu/).fill('fixture-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Khuôn mặt của tôi' })).toBeVisible()
}

// Chỉ dùng token giả của fixture; không gọi server thật, không khởi tạo tài khoản hoặc gửi email.
async function switchSession(page, state, asStudent, role = 'ADMIN', adminId = 'ADM1') {
  state.student = asStudent ? STUDENT : null
  if (!asStudent) state.actor = { ...state.actor, role, admin_id: adminId, is_first_login: 0 }
  await page.goto(asStudent ? STUDENT_PAGE : SUBJECT_PAGE)
  await page.evaluate(isStudent => {
    localStorage.removeItem('aegis.student-session')
    sessionStorage.removeItem('aegis.server-session')
    if (isStudent) localStorage.setItem('aegis.student-session', JSON.stringify({ access_token: 'student-access', refresh_token: 'student-refresh', student: true }))
    else sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' }))
  }, asStudent)
  await page.reload()
  await expect(page.getByRole('heading', { name: asStudent ? 'Khuôn mặt của tôi' : 'Yêu cầu đăng ký khuôn mặt' })).toBeVisible()
}

async function cameraFixture(page, isReal = true) {
  await fullCameraFixture(page, { diagnostics: false })
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({
    json: { success: true, result: { is_real: isReal, real_score: isReal ? .9 : .1, spoof_score: isReal ? .1 : .9 } },
  }))
}

async function scan(page, action = 'Đăng ký khuôn mặt') {
  await page.getByRole('button', { name: action, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('input[type=file]')).toHaveCount(0)
  await expect(submitButton(page)).toHaveCount(0)
  await startFull(page)
  await completeActive(page, expect)
  await expect(submitButton(page)).toBeVisible({ timeout: 15000 })
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['red', 'green', 'blue'])
}

async function review(page) {
  await requests(page).getByRole('button', { name: 'Xem và xét duyệt' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('img', { name: /Ảnh chờ duyệt/ })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Duyệt', exact: true })).toBeEnabled()
  await expect(dialog.getByRole('img')).toHaveAttribute('src', /^blob:/)
  return dialog
}

test('Issue #103: bốn trạng thái, cập nhật và hết hạn theo server, không tràn ngang', async ({ page }, info) => {
  const state = await fixture(page); await studentLogin(page, state)
  await expect(page.getByText('Chưa đăng ký', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('student-new.png'), animations: 'disabled' })
  state.studentFace.needs_update = true
  await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click()
  await expect(page.getByText('Cần cập nhật', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cập nhật khuôn mặt' })).toBeEnabled()
  state.studentFace.pending = true
  await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click()
  await expect(page.getByText('Đang chờ duyệt', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cập nhật khuôn mặt' })).toHaveCount(0)
  state.studentFace.pending = false
  await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click()
  await expect(page.getByText('Cần cập nhật', { exact: true })).toBeVisible()
  state.studentFace = { registered: true, pending: false, needs_update: false }
  await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click()
  await expect(page.getByText('Đã đăng ký', { exact: true })).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  expect(state.violations).toEqual([])
})

test('Issue #103: đủ 3 bước, gửi JPEG, giảng viên phụ trách duyệt, sinh viên thấy đã đăng ký', async ({ page, browserName }, info) => {
  test.skip(browserName === 'webkit', 'Camera fixture Chrome; Safari thật cần thử thiết bị.')
  test.setTimeout(90000)
  await cameraFixture(page)
  const state = await fixture(page); await studentLogin(page, state)
  await scan(page)
  expect(state.writes.filter(row => row.path === submitPath)).toHaveLength(0)
  await page.screenshot({ path: info.outputPath('student-captured.png'), animations: 'disabled' })
  await submitButton(page).click()
  await expect(page.getByText('Đang chờ duyệt', { exact: true })).toBeVisible()
  expect(state.writes.filter(row => row.path === submitPath).map(row => row.fields)).toEqual([{ photo: 'binary' }])
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('student-pending.png'), animations: 'disabled' })
  await switchSession(page, state, false)
  await expect(requests(page)).toContainText(STUDENT.full_name)
  await requests(page).scrollIntoViewIfNeeded()
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('lecturer-requests.png'), animations: 'disabled' })
  const dialog = await review(page)
  expect(state.facePhotoTokens.length).toBeGreaterThan(0)
  expect(state.facePhotoTokens.every(token => token === 'Bearer access-test')).toBe(true)
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('lecturer-review.png'), animations: 'disabled' })
  await dialog.getByRole('button', { name: 'Duyệt', exact: true }).click()
  await expect(page.getByText('Đã duyệt 1 yêu cầu.', { exact: true })).toBeVisible()
  await expect(page.getByText('Không có yêu cầu đang chờ', { exact: true })).toBeVisible()
  expect(state.writes.find(row => row.path.endsWith('/face-requests/decision')).body).toEqual({ approve: ['mock-request-1'], reject: [] })
  await switchSession(page, state, true)
  await expect(page.getByText('Đã đăng ký', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('student-registered.png'), animations: 'disabled' })
  expect(FACE_REQUEST_OPERATIONS.filter(operation => !state.seen.has(operation))).toEqual([])
  expect(state.violations).toEqual([])
})

test('Issue #103: Super Admin từ chối, sinh viên có thể quét và gửi lại', async ({ page, browserName }) => {
  test.setTimeout(90000)
  await cameraFixture(page)
  const state = await fixture(page); seedPending(state)
  await page.goto('/#/app/login')
  await switchSession(page, state, false, 'SUPER_ADMIN')
  const dialog = await review(page)
  await dialog.getByRole('button', { name: 'Từ chối', exact: true }).click()
  await expect(page.getByText('Đã từ chối 1 yêu cầu.', { exact: true })).toBeVisible()
  await switchSession(page, state, true)
  await expect(page.getByText('Chưa đăng ký', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeEnabled()
  if (browserName !== 'webkit') {
    await scan(page); await submitButton(page).click()
    await expect(page.getByText('Đang chờ duyệt', { exact: true })).toBeVisible()
  }
  expect(state.violations).toEqual([])
})

test('Issue #103: báo failed trong HTTP 200, thử lại ảnh lỗi, bảo vệ danh sách khi ngoài môn', async ({ page }, info) => {
  const state = await fixture(page); seedPending(state)
  state.facePhotoError = true; state.faceDecisionFailure = 'FACE_DUPLICATE'
  await page.goto('/#/app/login')
  await switchSession(page, state, false)
  await requests(page).getByRole('button', { name: 'Xem và xét duyệt' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Không tải được ảnh.', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Duyệt', exact: true })).toBeDisabled()
  state.facePhotoError = false
  await dialog.getByRole('button', { name: 'Thử tải ảnh lại' }).click()
  await expect(dialog.getByRole('button', { name: 'Duyệt', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Duyệt', exact: true }).click()
  await expect(page.getByText('SV001: Khuôn mặt đã thuộc sinh viên khác.', { exact: true })).toBeVisible()
  await expect(requests(page)).toContainText(STUDENT.full_name)
  await page.screenshot({ path: info.outputPath('partial-failure.png'), animations: 'disabled' })
  await switchSession(page, state, false, 'ADMIN', 'ADM_OTHER')
  await expect(page.getByText('Bạn không có quyền xem yêu cầu của môn này.', { exact: true })).toBeVisible()
  await expect(requests(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Xem và xét duyệt' })).toHaveCount(0)
  expect(state.violations).toEqual([])
})

test('Issue #103: ảnh mờ báo đúng lý do, lần sau phải quét lại', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Camera fixture Chrome; Safari thật cần thử thiết bị.')
  test.setTimeout(90000)
  await cameraFixture(page)
  const state = await fixture(page); state.faceRequestError = { status: 422, code: 'FACE_QUALITY_FAILED', message: 'Bad quality', details: { reason: 'BLUR_DETECTED' } }
  await studentLogin(page, state); await scan(page); await submitButton(page).click()
  await expect(page.getByText('Ảnh bị mờ. Giữ yên điện thoại rồi quét lại.', { exact: true })).toBeVisible()
  await expect(submitButton(page)).toHaveCount(0)
  expect(state.writes.filter(row => row.path === submitPath)).toHaveLength(1)
  state.faceRequestError = { status: 429, code: 'RATE_LIMITED', message: 'Too many requests' }
  // Lượt mới phải chạy lại đầy đủ; reset lại danh sách pha quan sát của fixture.
  await page.evaluate(() => { window.flashSeen = [] })
  await scan(page); await submitButton(page).click()
  await expect(page.getByText(/Bạn đã hết 5 lượt gửi hôm nay/)).toBeVisible()
  expect(state.writes.filter(row => row.path === submitPath)).toHaveLength(2)
  expect(state.violations).toEqual([])
})

test('Issue #103: liveness từ chối thì không mở nút gửi, thoát camera giải phóng track', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Camera fixture Chrome; Safari thật cần thử thiết bị.')
  test.setTimeout(60000)
  await cameraFixture(page, false)
  const state = await fixture(page); await studentLogin(page, state)
  await page.getByRole('button', { name: 'Đăng ký khuôn mặt', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await startFull(page); await completeActive(page, expect)
  await expect(dialog.getByRole('status')).toContainText('Chưa xác thực được ảnh', { timeout: 15000 })
  await expect(submitButton(page)).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  expect(state.writes.filter(row => row.path === submitPath)).toHaveLength(0)
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
})
