/* global window */
// Đăng nhập giảng viên (issue #53): đúng mật khẩu, đủ 3 bước, đúng khuôn mặt mới vào.
// Camera và server là giả lập: kiểm tra luồng, không đánh giá model nhận diện.
import { test, expect } from '@playwright/test'
import { fixture } from './server-fixture.js'
import { completeActive, fullCameraFixture, startFull } from './liveness-fixture.js'

const lecturer = { admin_id: 'ADM2', full_name: 'Trần Giảng Viên', email: 'gv@test.local', role: 'ADMIN', is_first_login: 0, has_face_embedding: true }
const verdict = is_real => ({ success: true, result: { is_real, real_score: is_real ? .83 : .1, spoof_score: is_real ? .12 : .9 } })
const mismatch = remaining_attempts => ({ code: 'FACE_VERIFICATION_FAILED', message: 'Khuôn mặt không khớp.', details: { remaining_attempts } })

test.beforeEach(({ browserName }) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome.')
  test.setTimeout(60000)
})

const session = page => page.evaluate(() => window.sessionStorage.getItem('aegis.server-session'))
const home = page => page.getByRole('heading', { name: 'Môn học phụ trách' })
const scanTitle = page => page.getByRole('heading', { name: 'Quét khuôn mặt', exact: true })
const loginTitle = page => page.getByRole('heading', { name: 'Đăng nhập', exact: true })

async function submitPassword(page) {
  await page.getByLabel(/^Email/).fill('gv@test.local'); await page.getByLabel(/^Mật khẩu/).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}
async function open(page, { actor = {}, faceLogin = [], real = true, camera = {} } = {}) {
  await fullCameraFixture(page, { diagnostics: false, ...camera })
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({ json: verdict(real) }))
  const state = await fixture(page); Object.assign(state.actor, lecturer, actor); state.faceLogin.push(...faceLogin)
  await page.goto('/#/app/login'); await submitPassword(page)
  return state
}
async function rescan(page) {
  await page.getByRole('button', { name: 'Xác thực lại', exact: true }).click(); await completeActive(page, expect)
}

test('đăng nhập khuôn mặt: đủ 3 bước và khớp mới lưu phiên, gửi token tạm kèm ảnh của lượt đó', async ({ page }, info) => {
  const state = await open(page)
  await expect(scanTitle(page)).toBeVisible()
  await expect(page.getByText('Trần Giảng Viên', { exact: true })).toBeVisible()
  expect(await session(page)).toBeNull()
  await page.screenshot({ path: info.outputPath('quet-mat.png'), fullPage: true })
  await startFull(page)
  await expect(page.getByRole('status')).toContainText('1/3')
  expect(state.faceLoginTokens).toEqual([])
  await completeActive(page, expect)
  await expect(home(page)).toBeVisible({ timeout: 15000 })
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['red', 'green', 'blue'])
  expect(state.faceLoginTokens).toEqual(['Bearer face-token'])
  expect(state.writes.find(row => row.path === '/auth/face-verify').fields).toEqual({ image: 'binary' })
  expect(JSON.parse(await session(page))).toEqual({ access_token: 'access-test', refresh_token: 'refresh-test' })
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  expect(state.violations).toEqual([])
})

test('đăng nhập khuôn mặt: sai mặt thì báo số lần còn lại, quét lại từ bước 1; hết lượt thì về nhập mật khẩu', async ({ page }, info) => {
  const state = await open(page, { faceLogin: [mismatch(1), { status: 401, code: 'TOO_MANY_FACE_ATTEMPTS', message: 'Sai quá số lần.' }] })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByText('Khuôn mặt không khớp với tài khoản. Còn 1 lần thử.', { exact: true })).toBeVisible({ timeout: 15000 })
  await page.screenshot({ path: info.outputPath('sai-mat.png'), fullPage: true })
  expect(await session(page)).toBeNull(); await expect(home(page)).toHaveCount(0)
  await rescan(page)
  await expect(page.getByText('Khuôn mặt không khớp quá số lần cho phép. Nhập lại mật khẩu để thử tiếp.', { exact: true })).toBeVisible({ timeout: 15000 })
  await expect(loginTitle(page)).toBeVisible(); await expect(page.getByLabel(/^Mật khẩu/)).toHaveValue('')
  expect(await session(page)).toBeNull(); expect(state.faceLoginTokens).toHaveLength(2)
  expect(state.writes.some(row => row.path === '/auth/refresh')).toBe(false)
})

test('đăng nhập khuôn mặt: token tạm hết hạn thì về nhập mật khẩu; server lỗi thì cho quét lại', async ({ page }) => {
  await open(page, { faceLogin: [{ status: 503, code: 'FACE_SERVICE_ERROR', message: 'Dịch vụ nhận diện khuôn mặt tạm thời không phản hồi.' }, { status: 401, code: 'INVALID_TOKEN', message: 'Token hết hạn' }] })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByText('Dịch vụ nhận diện khuôn mặt tạm thời không phản hồi.', { exact: true })).toBeVisible({ timeout: 15000 })
  expect(await session(page)).toBeNull()
  await rescan(page)
  await expect(page.getByText('Đã quá thời gian quét mặt. Nhập lại mật khẩu để thử tiếp.', { exact: true })).toBeVisible({ timeout: 15000 })
  await expect(loginTitle(page)).toBeVisible(); expect(await session(page)).toBeNull()
})

test('đăng nhập khuôn mặt: không đạt flash hoặc bị coi là ảnh giả thì không gửi ảnh lên server nhóm 1', async ({ page }) => {
  const state = await open(page, { real: false })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('status')).toContainText('Chưa xác thực được ảnh', { timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Sử dụng ảnh này' })).toHaveCount(0)
  expect(state.faceLoginTokens).toEqual([]); expect(await session(page)).toBeNull()
})

test('đăng nhập khuôn mặt: màn hình không phản xạ ánh sáng thì dừng ở bước 3', async ({ page }) => {
  const state = await open(page, { camera: { reflected: false } })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByText('Chưa đo được phản xạ ánh sáng.', { exact: false })).toBeVisible({ timeout: 15000 })
  expect(state.faceLoginTokens).toEqual([]); expect(await session(page)).toBeNull()
})

test('đăng nhập khuôn mặt: tải lại trang, quay lại hoặc gõ thẳng địa chỉ đều không vào được', async ({ page }) => {
  await open(page); await expect(scanTitle(page)).toBeVisible()
  await page.goto('/#/app/students'); await expect(loginTitle(page)).toBeVisible()
  await page.goto('/#/app/login'); await submitPassword(page); await expect(scanTitle(page)).toBeVisible()
  await page.reload(); await expect(loginTitle(page)).toBeVisible()
  await submitPassword(page); await expect(scanTitle(page)).toBeVisible()
  await page.getByRole('button', { name: 'Quay lại đăng nhập', exact: true }).click(); await expect(loginTitle(page)).toBeVisible()
  expect(await session(page)).toBeNull()
})

test('đăng nhập khuôn mặt: rời màn khi server đang so mặt thì kết quả về trễ không mở phiên', async ({ page }) => {
  await open(page)
  let release, arrived
  const held = new Promise(resolve => { release = resolve }), requested = new Promise(resolve => { arrived = resolve })
  await page.route('**/api/v1/auth/face-verify', async route => { arrived(); await held; await route.fallback().catch(() => {}) })
  await startFull(page); await completeActive(page, expect); await requested
  await page.getByRole('button', { name: 'Quay lại đăng nhập', exact: true }).click(); await expect(loginTitle(page)).toBeVisible()
  release(); await page.waitForTimeout(500)
  await expect(loginTitle(page)).toBeVisible(); expect(await session(page)).toBeNull()
})

test('giảng viên chưa đăng ký khuôn mặt: đúng mật khẩu vẫn không vào, báo liên hệ Super Admin', async ({ page }, info) => {
  await open(page, { actor: { has_face_embedding: false } })
  await expect(page.getByText('Tài khoản chưa đăng ký khuôn mặt nên chưa đăng nhập được. Liên hệ Super Admin để đăng ký khuôn mặt.', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('chua-dang-ky.png'), fullPage: true })
  expect(await session(page)).toBeNull(); await expect(home(page)).toHaveCount(0)
})

test('đăng nhập lần đầu: quét mặt xong vẫn bị bắt đổi mật khẩu', async ({ page }) => {
  await open(page, { actor: { is_first_login: 1 } })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại', exact: true })).toBeVisible({ timeout: 15000 })
  await expect(home(page)).toHaveCount(0)
})
