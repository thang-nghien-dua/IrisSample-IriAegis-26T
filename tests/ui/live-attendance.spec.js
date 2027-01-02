/* global window, document */
// Điểm danh trực tiếp (issue #52): camera mở suốt, mỗi người qua đủ 3 bước rồi gửi
// POST /attendance/face/identify. Fixture giả lập server Nhóm 1, kiểm tra điều phối, không đánh giá model.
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

async function openLive(page, options, identify = []) {
  await fullCameraFixture(page, options)
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({ json: real }))
  const state = await fixture(page); state.identify.push(...identify); await login(page)
  await page.goto('/#/app/attendance?course=WEB301')
  await page.getByRole('button', { name: 'Điểm danh trực tiếp', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Điểm danh trực tiếp', exact: true })).toBeVisible()
  await page.getByLabel('Tôi đồng ý dùng ánh sáng nhiều màu', { exact: false }).check()
  await page.getByRole('button', { name: 'Bắt đầu điểm danh', exact: true }).click()
  return state
}

test('trực tiếp: hai người lần lượt qua 3 bước được ghi nhận, camera mở suốt, không bấm chọn sinh viên', async ({ page }, info) => {
  test.setTimeout(60000)
  const state = await openLive(page, { diagnostics: false })

  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 01', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()
  expect(await page.evaluate(() => window.flashSeen)).toEqual(['red', 'green', 'blue'])
  await page.screenshot({ path: info.outputPath('live-recorded.png'), fullPage: true })
  await page.locator('.embedded-camera .viewport').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('live-recorded-viewport.png') })

  // Không bấm gì: tự quay lại bước 1 cho người tiếp theo.
  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 02', { exact: true })).toBeVisible({ timeout: 10000 })
  const log = page.getByRole('list', { name: 'Sinh viên vừa ghi nhận' })
  await expect(log.getByRole('listitem')).toHaveCount(2)
  await expect(log.getByRole('listitem').first()).toContainText('SV002')

  // Một camera cho cả buổi, chưa tắt. Mỗi lượt chỉ gửi mã môn + ảnh, không gửi mã sinh viên hay giờ.
  expect(await page.evaluate(() => window.cameraCalls)).toBe(1)
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'live'))).toBe(true)
  const sent = state.writes.filter(row => row.path.startsWith('/attendance'))
  expect(sent.map(row => row.path)).toEqual(['/attendance/face/identify', '/attendance/face/identify'])
  expect(Object.keys(sent[0].fields).sort()).toEqual(['image', 'subject_id'])
  expect(sent[0].fields.subject_id).toBe('WEB301')
  expect(state.violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'Kết thúc điểm danh', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Điểm danh trực tiếp', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  // Quay về danh sách lớp: tải lại từ server nên hai người vừa quét hiện đã ghi nhận.
  await expect(page.locator('.attendance-receipt')).toHaveCount(2)
})

test('trực tiếp: gửi khung hình gốc của camera, không phải ảnh xem trước đã lật gương', async ({ page }) => {
  test.setTimeout(60000)
  // Ghi lại phép lật và cỡ của từng canvas được xuất thành Blob, rồi đối chiếu với ảnh gửi đi.
  await page.addInitScript(() => {
    window.exported = []; window.sentImage = null
    const toBlob = window.HTMLCanvasElement.prototype.toBlob
    window.HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      const info = { width: this.width, height: this.height, scaleX: this.getContext('2d').getTransform().a }
      return toBlob.call(this, blob => { window.exported.push({ ...info, blob }); callback(blob) }, ...args)
    }
    const send = window.fetch
    window.fetch = function (url, options) {
      if (String(url).endsWith('/attendance/face/identify')) window.sentImage = options.body.get('image')
      return send.call(this, url, options)
    }
  })
  await openLive(page, { diagnostics: false })
  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 01', { exact: true })).toBeVisible({ timeout: 10000 })
  const sent = await page.evaluate(async () => {
    const bytes = async blob => new Uint8Array(await blob.arrayBuffer()).join()
    const target = await bytes(window.sentImage)
    for (const { blob, ...info } of window.exported) if (await bytes(blob) === target) return { ...info, type: window.sentImage.type }
    return null
  })
  expect(sent).toEqual({ width: 720, height: 1280, scaleX: 1, type: 'image/jpeg' })
})

for (const button of ['← Danh sách lớp', 'Tắt camera']) test(`trực tiếp: bấm "${button}" khi đang nhận diện thì hủy request`, async ({ page }) => {
  test.setTimeout(60000)
  await openLive(page, { diagnostics: false })
  let release
  const held = new Promise(resolve => { release = resolve })
  await page.route('**/attendance/face/identify', async route => { await held; await route.abort().catch(() => {}) })
  const isIdentify = request => request.url().endsWith('/attendance/face/identify')
  const started = page.waitForRequest(isIdentify), cancelled = page.waitForEvent('requestfailed', { predicate: isIdentify, timeout: 10000 })
  await passThreeSteps(page)
  await started
  await page.getByRole('button', { name: button, exact: true }).click()
  expect((await cancelled).failure().errorText).toContain('ERR_ABORTED')
  release()
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  await expect(page.getByText('Chưa nhận diện được', { exact: false })).toHaveCount(0)
})

test('trực tiếp: đã điểm danh, người lạ, khẩu trang và hai người cùng lúc đều không ghi thêm', async ({ page }, info) => {
  test.setTimeout(90000)
  await openLive(page, { diagnostics: false }, ['SV003', 'SV003',
    { code: 'FACE_MISMATCH', message: 'Không tìm thấy sinh viên nào trong lớp khớp với khuôn mặt vừa chụp.' },
    { code: 'FACE_QUALITY_FAILED', message: 'Phát hiện đeo khẩu trang. Vui lòng bỏ khẩu trang rồi chụp lại.', details: { reason: 'MASK_DETECTED' } },
    { code: 'AMBIGUOUS_MATCH', message: 'Khuôn mặt khớp nhiều sinh viên.' }])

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

  await passThreeSteps(page)
  await expect(page.getByText('Chưa chắc là ai, không ghi nhận', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()

  // Hai người trước camera: báo và làm lại từ bước 1, không gửi ảnh.
  await expect(cameraStatus(page)).toContainText('1/3', { timeout: 10000 })
  await pose(page, { count: 2 })
  await expect(cameraStatus(page)).toContainText('Chỉ để một người trong khung hình')
  await pose(page, {})
  await expect(cameraStatus(page)).toContainText('1/3')
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (1)' })).toBeVisible()
})

test('trực tiếp: chỉ dùng cho hôm nay, ngày khác khóa nút và nói lý do', async ({ page }) => {
  await fixture(page); await login(page)
  await page.goto('/#/app/attendance?course=WEB301&date=2026-01-05')
  await expect(page.getByRole('button', { name: 'Điểm danh trực tiếp', exact: true })).toBeDisabled()
  await expect(page.getByText('Điểm danh trực tiếp và mã QR chỉ dùng cho hôm nay', { exact: false })).toBeVisible()
})

test('trực tiếp: lượt không đạt báo lý do, camera vẫn mở rồi tự cho thử lại', async ({ page }) => {
  test.setTimeout(60000)
  await openLive(page, { reflected: false })
  await passThreeSteps(page)
  await expect(page.getByRole('alert')).toContainText('Phản xạ ánh sáng không đạt', { timeout: 10000 })
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'live'))).toBe(true)
  // Sau vài giây tự về bước 1, không phải mở lại camera.
  await expect(cameraStatus(page)).toContainText('1/3', { timeout: 10000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => window.cameraCalls)).toBe(1)
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (0)' })).toBeVisible()
})

test('trực tiếp: server lỗi 503 không báo thành công, giữ camera chờ bấm Quét tiếp; gửi lại vẫn một lượt', async ({ page }, info) => {
  test.setTimeout(90000)
  const state = await openLive(page, { diagnostics: false }, [{ status: 503, code: 'FACE_SERVICE_ERROR', message: 'Dịch vụ nhận diện đang bận.' }, 'SV001'])
  await passThreeSteps(page)
  await expect(page.getByText('Chưa nhận diện được, chưa ghi nhận', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (0)' })).toBeVisible()
  // Không tự quét tiếp: camera vẫn mở, chờ giảng viên bấm.
  await page.waitForTimeout(3500)
  await expect(cameraStatus(page)).toContainText('Bấm Quét tiếp')
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'live'))).toBe(true)
  await page.screenshot({ path: info.outputPath('live-503-paused.png'), fullPage: true })
  await page.getByRole('button', { name: 'Quét tiếp', exact: true }).click()
  await passThreeSteps(page)
  await expect(page.getByText('Đã ghi nhận: Sinh viên kiểm thử 01', { exact: true })).toBeVisible({ timeout: 10000 })
  expect(await page.evaluate(() => window.cameraCalls)).toBe(1)
  expect(state.checkins.filter(row => row.student_id === 'SV001' && row.subject_id === 'WEB301').length).toBeLessThanOrEqual(1)
})

test('trực tiếp: lớp chưa có dữ liệu khuôn mặt thì dừng quét và tắt camera', async ({ page }, info) => {
  test.setTimeout(60000)
  await openLive(page, { diagnostics: false }, [{ code: 'NOT_ENROLLED', message: 'Môn học chưa có sinh viên nào đăng ký khuôn mặt.' }])
  await passThreeSteps(page)
  await expect(page.getByText('Đã dừng điểm danh trực tiếp', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('Chưa có sinh viên nào trong môn này có ảnh khuôn mặt dùng được.', { exact: false })).toBeVisible()
  await expect(cameraStatus(page)).toContainText('Đã dừng quét')
  // Dừng do server, không phải lỗi flash: không hiện nút tải số đo ánh sáng.
  await expect(page.getByRole('button', { name: 'Lưu thông tin lỗi', exact: true })).toHaveCount(0)
  // Quét lại cũng không được: không mời mở lại camera, chỉ còn Kết thúc điểm danh.
  await expect(page.getByRole('button', { name: 'Mở lại camera', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Tôi đồng ý dùng ánh sáng nhiều màu', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Kết thúc điểm danh', exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('live-stopped.png'), fullPage: true })
  expect(await page.evaluate(() => window.testTracks.every(track => track.readyState === 'ended'))).toBe(true)
  await page.waitForTimeout(3500)
  await expect(cameraStatus(page)).not.toContainText('1/3')
})

test('trực tiếp: server báo ảnh giả hai lần liên tiếp thì gợi ý điểm danh thủ công', async ({ page }) => {
  test.setTimeout(90000)
  const spoof = { code: 'FACE_QUALITY_FAILED', message: 'Phát hiện dấu hiệu giả mạo khuôn mặt.', details: { reason: 'SPOOF_DETECTED' } }
  await openLive(page, { diagnostics: false }, [spoof, spoof])
  await passThreeSteps(page)
  await expect(page.getByText('Server nghi là ảnh giả, không ghi nhận', { exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('dùng điểm danh thủ công', { exact: false })).toHaveCount(0)
  await passThreeSteps(page)
  await expect(page.getByText('dùng điểm danh thủ công', { exact: false })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Vừa ghi nhận (0)' })).toBeVisible()
})
