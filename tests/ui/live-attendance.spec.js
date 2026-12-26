/* global window, document */
// Điểm danh trực tiếp (issue #52): camera mở suốt, mỗi người qua đủ 3 bước, kết quả nhận diện giả
// vì Nhóm 1 chưa có API nhận diện trong lớp. Fixture kiểm tra điều phối, không đánh giá model.
import { test, expect } from '@playwright/test'
import { fixture, login } from './server-fixture.js'
import { fullCameraFixture } from './liveness-fixture.js'

const real = { success: true, result: { is_real: true, real_score: .83, spoof_score: .12 } }

test.beforeEach(({ browserName }) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome, WebKit không hỗ trợ.')
})

const cameraStatus = page => page.locator('.detect-status')
const pose = (page, value) => page.evaluate(next => { window.facePose = next }, value)

// Một người: chớp mắt, quay trái, quay phải, nhìn thẳng; flash chạy tự động sau đó.
async function passThreeSteps(page) {
  await expect(cameraStatus(page)).toContainText('1/3', { timeout: 10000 })
  await page.waitForTimeout(400)
  await pose(page, { blink: .6 }); await page.waitForTimeout(180)
  await pose(page, {}); await expect(cameraStatus(page)).toContainText('2/3')
  await pose(page, { yaw: -18, nose: .44 }); await page.waitForTimeout(160)
  await pose(page, { yaw: 18, nose: .56 }); await page.waitForTimeout(160)
  await pose(page, {})
}

async function openLive(page, options) {
  await fullCameraFixture(page, options)
  await page.route('**/liveness-api/**', route => route.fulfill({ json: real }))
  const state = await fixture(page); await login(page)
  await page.goto('/#/app/attendance?course=WEB301')
  await page.getByRole('button', { name: 'Điểm danh trực tiếp', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Điểm danh trực tiếp', exact: true })).toBeVisible()
  await page.getByLabel('Tôi đồng ý dùng ánh sáng đỏ/xanh', { exact: false }).check()
  await page.getByRole('button', { name: 'Bắt đầu điểm danh', exact: true }).click()
  return state
}

test('trực tiếp: hai người lần lượt qua 3 bước được ghi nhận, camera mở suốt, không bấm chọn sinh viên', async ({ page }, info) => {
  test.setTimeout(60000)
  const state = await openLive(page, { diagnostics: false })
  await expect(page.getByText('Đang dùng kết quả giả', { exact: true })).toBeVisible()

  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 01', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['red', 'blue'])
  await page.screenshot({ path: info.outputPath('live-recorded.png'), fullPage: true })
  await page.locator('.embedded-camera .viewport').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('live-recorded-viewport.png') })

  // Không bấm gì: tự quay lại bước 1 cho người tiếp theo.
  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 02', { exact: true })).toBeVisible({ timeout: 10000 })
  const log = page.getByRole('list', { name: 'Sinh viên vừa ghi nhận' })
  await expect(log.getByRole('listitem')).toHaveCount(2)
  await expect(log.getByRole('listitem').first()).toContainText('SV002')

  // Một camera cho cả buổi, chưa tắt; kết quả giả không ghi gì lên server.
  expect(await page.evaluate(() => window.cameraCalls)).toBe(1)
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'live'))).toBe(true)
  expect(state.writes.filter(row => row.path.startsWith('/attendance'))).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'Kết thúc điểm danh', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Điểm danh trực tiếp', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
})

test('trực tiếp: đã điểm danh, người lạ, khẩu trang và hai người cùng lúc đều không ghi thêm', async ({ page }, info) => {
  test.setTimeout(90000)
  await openLive(page, { diagnostics: false })
  await page.evaluate(() => { window.__aegisLiveMock = ['SV003', 'SV003', 'unknown', 'mask'] })

  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 03', { exact: true })).toBeVisible({ timeout: 10000 })

  await passThreeSteps(page)
  await expect(page.getByText('Sinh viên kiểm thử 03 đã điểm danh', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()

  await passThreeSteps(page)
  await expect(page.getByText('Không nhận ra sinh viên trong lớp', { exact: true })).toBeVisible({ timeout: 10000 })

  await passThreeSteps(page)
  await expect(page.getByText('Phát hiện đeo khẩu trang', { exact: false })).toBeVisible({ timeout: 10000 })
  await page.screenshot({ path: info.outputPath('live-mask-rejected.png'), fullPage: true })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()

  // Hai người trước camera: báo và làm lại từ bước 1, không gửi ảnh.
  await expect(cameraStatus(page)).toContainText('1/3', { timeout: 10000 })
  await pose(page, { count: 2 })
  await expect(cameraStatus(page)).toContainText('Chỉ để một người trong khung hình')
  await pose(page, {})
  await expect(cameraStatus(page)).toContainText('1/3')
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()
})

test('trực tiếp: lượt không đạt báo lý do, camera vẫn mở rồi tự cho thử lại', async ({ page }) => {
  test.setTimeout(60000)
  await openLive(page, { reflected: false })
  await passThreeSteps(page)
  await expect(page.getByRole('alert')).toContainText('Phản xạ đỏ/xanh không đạt', { timeout: 10000 })
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'live'))).toBe(true)
  // Sau vài giây tự về bước 1, không phải mở lại camera.
  await expect(cameraStatus(page)).toContainText('1/3', { timeout: 10000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => window.cameraCalls)).toBe(1)
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (0)' })).toBeVisible()
})
