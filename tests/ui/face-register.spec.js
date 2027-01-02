/* global window, document */
// Đăng ký khuôn mặt giảng viên: chỉ nhận ảnh vừa qua đủ 3 bước, không nhận ảnh chọn từ máy.
// Camera và server là giả lập: kiểm tra luồng, không đánh giá model nhận diện.
import { test, expect } from '@playwright/test'
import { fixture, login } from './server-fixture.js'
import { completeActive, fullCameraFixture, startFull } from './liveness-fixture.js'

const teacher = { admin_id: 'ADM2', full_name: 'Trần Giảng Viên', email: 'gv@test.local', role: 'ADMIN', is_first_login: 0, has_face_embedding: false }
const verdict = is_real => ({ success: true, result: { is_real, real_score: is_real ? .83 : .1, spoof_score: is_real ? .12 : .9 } })

test.beforeEach(({ browserName }) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome.')
  test.setTimeout(60000)
})

const saved = state => state.writes.filter(row => row.path === '/admins/ADM2/face')
const save = page => page.getByRole('button', { name: 'Lưu khuôn mặt', exact: true })

async function open(page, { real = true, camera = {} } = {}) {
  await fullCameraFixture(page, { diagnostics: false, ...camera })
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({ json: verdict(real) }))
  const state = await fixture(page); state.admins.push({ ...teacher })
  await login(page); await page.goto('/#/app/admins/ADM2')
  await page.getByRole('button', { name: 'Đăng ký khuôn mặt', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Đăng ký khuôn mặt' })).toBeVisible()
  return state
}

test('đăng ký mặt giảng viên: không có ô chọn ảnh, đủ 3 bước mới lưu được', async ({ page }, info) => {
  const state = await open(page), dialog = page.getByRole('dialog')
  await expect(dialog.locator('input[type=file]')).toHaveCount(0)
  await expect(save(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Bắt đầu xác thực', exact: true })).toBeInViewport({ ratio: 1 })
  await page.waitForTimeout(400) // hết hiệu ứng mở hộp thoại
  await page.screenshot({ path: info.outputPath('truoc-khi-quet.png') })
  await startFull(page)
  await expect(dialog.getByRole('status')).toContainText('1/3')
  await page.screenshot({ path: info.outputPath('dang-quet.png') })
  await completeActive(page, expect)
  // Màu nháy phải phủ cả cửa sổ dù camera nằm trong hộp thoại.
  const cover = await page.waitForFunction(() => {
    const box = document.querySelector('.liveness-flash-surround')?.getBoundingClientRect()
    return box && { x: box.x, y: box.y, full: box.width >= window.innerWidth && box.height >= window.innerHeight }
  })
  expect(await cover.jsonValue()).toEqual({ x: 0, y: 0, full: true })
  await page.screenshot({ path: info.outputPath('nhay-mau.png') })
  await expect(save(page)).toBeVisible({ timeout: 15000 })
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['red', 'green', 'blue'])
  expect(saved(state)).toHaveLength(0)
  await page.screenshot({ path: info.outputPath('da-quet.png') })
  await save(page).click()
  await expect(page.getByText('Đã đăng ký khuôn mặt.', { exact: true }).first()).toBeVisible()
  expect(saved(state).map(row => row.fields)).toEqual([{ photo: 'binary' }])
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  expect(state.violations).toEqual([])
})

test('đăng ký mặt giảng viên: bị coi là ảnh giả thì không lưu được', async ({ page }) => {
  const state = await open(page, { real: false })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Chưa xác thực được ảnh', { timeout: 15000 })
  await expect(save(page)).toHaveCount(0); expect(saved(state)).toHaveLength(0)
})

test('đăng ký mặt giảng viên: màn hình không phản xạ ánh sáng thì dừng ở bước 3', async ({ page }) => {
  const state = await open(page, { camera: { reflected: false } })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByText('Chưa đo được phản xạ ánh sáng.', { exact: false })).toBeVisible({ timeout: 15000 })
  await expect(save(page)).toHaveCount(0); expect(saved(state)).toHaveLength(0)
})

test('đăng ký mặt giảng viên: server từ chối thì báo lý do, quét lại từ bước 1', async ({ page }) => {
  await open(page)
  await page.route('**/api/v1/admins/ADM2/face', route => route.fulfill({ status: 409, json: { error: { code: 'FACE_ALREADY_REGISTERED', message: 'Trùng', details: { admin_id: 'ADM1' } } } }))
  await startFull(page); await completeActive(page, expect)
  await save(page).click({ timeout: 15000 })
  await expect(page.getByText('Khuôn mặt này đã đăng ký cho tài khoản ADM1.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quét lại', exact: true }).click()
  await expect(save(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Bắt đầu xác thực', exact: true })).toBeVisible()
})
