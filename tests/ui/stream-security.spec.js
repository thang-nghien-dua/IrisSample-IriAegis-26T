/* global window, navigator */
// Nhóm 4 task 1.3 trên Web: chặn camera ảo, F12 ghi đè camera, và quét điện thoại/laptop trước camera.
// Camera và mô hình là fixture; API Nhóm 4 được giả bằng page.route (không phải server thật).
import { test, expect } from '@playwright/test'
import { fullCameraFixture, startFull, completeActive } from './liveness-fixture.js'
const real = { success: true, result: { is_real: true, real_score: .83, spoof_score: .12 } }
const clean = { success: true, result: { detected: false, label: '', score: .05 } }

async function routes(page, { object = route => route.fulfill({ json: clean }) } = {}) {
  const calls = { scan: 0, antiSpoof: 0 }
  await page.route('**/liveness-api/api/v1/ai/detect-spoof-object', route => { calls.scan++; return object(route, calls) })
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => { calls.antiSpoof++; return route.fulfill({ json: real }) })
  return calls
}

test('camera ảo (OBS) bị chặn ngay khi mở, tắt camera, không gửi ảnh', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true, cameraLabel: 'OBS Virtual Camera' })
  const calls = await routes(page)
  await page.goto('/#/camera'); await startFull(page)
  await expect(page.getByRole('alert')).toContainText('camera ảo')
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  expect(calls).toEqual({ scan: 0, antiSpoof: 0 })
})

test('trình duyệt tự động (WebDriver) bị chặn', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true })
  const calls = await routes(page)
  await page.goto('/#/camera'); await startFull(page)
  await expect(page.getByRole('alert')).toContainText('điều khiển tự động')
  expect(calls.antiSpoof).toBe(0)
})

test('mở F12 ghi đè getUserMedia giữa chừng bị chặn trong khoảng 0,5 giây', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true })
  const calls = await routes(page)
  await page.goto('/#/camera'); await startFull(page)
  await expect(page.getByRole('status')).toContainText('1/3')
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => null })
  await expect(page.getByRole('alert')).toContainText('can thiệp vào mã camera', { timeout: 3000 })
  expect(calls.antiSpoof).toBe(0)
})

test('giơ điện thoại trước camera khi đang xác thực: dừng phiên, không gọi anti-spoof', async ({ page }, info) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true })
  const calls = await routes(page, { object: (route, count) => route.fulfill({ json: count.scan >= 2
    ? { success: true, result: { detected: true, label: 'cell phone', score: .61 } } : clean }) })
  await page.goto('/#/camera'); await startFull(page)
  await expect(page.getByRole('alert')).toContainText('Phát hiện điện thoại trước camera', { timeout: 5000 })
  await page.screenshot({ path: info.outputPath('phat-hien-dien-thoai.png') })
  expect(calls.scan).toBeGreaterThanOrEqual(2); expect(calls.antiSpoof).toBe(0)
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
})

test('camera thật, không có vật thể: quét định kỳ + quét chốt cuối rồi mới anti-spoof', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true })
  const calls = await routes(page)
  await page.goto('/#/camera'); await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('status')).toContainText('Đã hoàn tất kiểm tra')
  expect(calls.scan).toBeGreaterThanOrEqual(2); expect(calls.antiSpoof).toBe(1)
})

test('ảnh chốt cuối có laptop: kết quả không đạt, không gọi anti-spoof', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true })
  let finalPhase = false
  const calls = await routes(page, { object: route => route.fulfill({ json: finalPhase
    ? { success: true, result: { detected: true, label: 'laptop', score: .5 } } : clean }) })
  await page.goto('/#/camera'); await startFull(page); await completeActive(page, expect)
  finalPhase = true
  await expect(page.getByText('Phát hiện laptop trước camera')).toBeVisible({ timeout: 8000 })
  expect(calls.antiSpoof).toBe(0)
})

test('server Nhóm 4 bản cũ (chưa có API quét vật thể, 404): vẫn xác thực được', async ({ page }) => {
  await fullCameraFixture(page, { streamSecurity: true, cleanBrowser: true })
  const calls = await routes(page, { object: route => route.fulfill({ status: 404, json: { detail: 'Not Found' } }) })
  await page.goto('/#/camera'); await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('status')).toContainText('Đã hoàn tất kiểm tra')
  expect(calls.scan).toBe(1); expect(calls.antiSpoof).toBe(1)
})
