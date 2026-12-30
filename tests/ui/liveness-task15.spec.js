/* global window */
// Nhóm 4 task1.5: màu nháy do server chọn, chấm deepfake từ chuỗi khung hình. Fixture chỉ kiểm tra điều phối.
import { test, expect } from '@playwright/test'
import { fullCameraFixture, startFull, completeActive, notDeepfake } from './liveness-fixture.js'

const real = { success: true, result: { is_real: true, real_score: .9, spoof_score: .01 } }
const colors = [{ id: 'orange', name: 'Cam', hex: '#FF6A00', rgb: [255, 106, 0] }, { id: 'teal', name: 'Xanh ngọc', hex: '#00C896', rgb: [0, 200, 150] },
  { id: 'purple', name: 'Tím', hex: '#B400FF', rgb: [180, 0, 255] }, { id: 'lime', name: 'Xanh chanh', hex: '#66FF00', rgb: [102, 255, 0] }]

test.beforeEach(async ({ browserName, page }) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome.')
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({ json: real }))
})
// Web đang tạm tắt deepfake; các test chấm deepfake bật lại bằng cờ chỉ có ở bản test.
const run = async (page, { check = true, ...options } = {}) => { if (check) await page.addInitScript(() => { window.__aegisDeepfake = 'on' }); await fullCameraFixture(page, { diagnostics: false, ...options }); await page.goto('/#/camera') }

test('task1.5: nháy đúng 4 màu server chọn và gửi chuỗi khung hình chấm deepfake', async ({ page }, info) => {
  await run(page, { colors }); let body = ''
  await page.route('**/ai/detect-deepfake', route => { body = route.request().postDataBuffer()?.toString('latin1'); return route.fulfill({ json: { success: true, result: notDeepfake } }) })
  await startFull(page); await completeActive(page, expect)
  await expect(page.locator('[data-flash-phase=purple]')).toBeVisible()
  await page.screenshot({ path: info.outputPath('flash-purple.png') })
  await expect(page.getByRole('status')).toContainText('Đã hoàn tất kiểm tra')
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['orange', 'teal', 'purple', 'lime'])
  const sent = body.match(/name="frames"/g).length
  expect(sent).toBeGreaterThanOrEqual(2); expect(sent).toBeLessThanOrEqual(12)
})
test('task1.5: server báo deepfake thì không nhận ảnh dù MiniVision trả REAL', async ({ page }, info) => {
  await run(page, { deepfake: { ...notDeepfake, is_fake: true, fake_score: .81 } })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('alert')).toContainText('Phát hiện dấu hiệu deepfake')
  await expect(page.getByRole('status')).toContainText('Chưa xác thực được ảnh')
  await page.screenshot({ path: info.outputPath('deepfake-rejected.png'), fullPage: true })
})
test('task1.5: đang tạm tắt deepfake thì không gọi API đó, vẫn đủ 3 bước và MiniVision', async ({ page }) => {
  await run(page, { check: false, colors, deepfake: { ...notDeepfake, is_fake: true, fake_score: .93 } })
  let deepfakeCalls = 0, passiveCalls = 0, result = real
  await page.route('**/ai/detect-deepfake', route => { deepfakeCalls++; return route.fallback() })
  await page.route('**/ai/anti-spoof', route => { passiveCalls++; return route.fulfill({ json: result }) })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('status')).toContainText('Đã hoàn tất kiểm tra')
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['orange', 'teal', 'purple', 'lime'])
  expect([deepfakeCalls, passiveCalls]).toEqual([0, 1])
  result = { success: true, result: { is_real: false, real_score: .1, spoof_score: .9 } }
  await page.reload(); await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('status')).toContainText('Chưa xác thực được ảnh')
  expect([deepfakeCalls, passiveCalls]).toEqual([0, 2])
})
test('task1.5: server chưa bật deepfake (0 cặp ảnh) thì báo lỗi, không cho qua', async ({ page }) => {
  await run(page, { deepfake: { ...notDeepfake, fake_score: 0, num_pairs: 0, pair_scores: [] } })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('alert')).toContainText('chưa bật được kiểm tra deepfake')
})
test('task1.5: server Nhóm 4 bản cũ thì báo cần cập nhật và không nháy màu', async ({ page }) => {
  await run(page)
  await page.route('**/liveness/challenge', route => route.fulfill({ status: 404, json: { detail: 'Not Found' } }))
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByRole('alert')).toContainText('bản task1.5')
  expect(await page.evaluate(() => window.flashSeen)).toEqual([])
})
