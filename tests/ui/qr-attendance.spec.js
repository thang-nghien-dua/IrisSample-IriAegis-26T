/* global window, document, navigator, Image */
// Điểm danh bằng mã QR. Fixture giả lập server Nhóm 1 và camera; đọc mã QR thật từ ảnh chụp màn hình.
import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { fixture, login, qrCode } from './server-fixture.js'
import { completeActive, fullCameraFixture, startFull } from './liveness-fixture.js'

const student = { student_id: 'SV001', full_name: 'Sinh viên kiểm thử 01', email: 'sv1@test.local', role: 'STUDENT' }
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

// Giải mã ảnh PNG bằng chính jsQR mà web dùng để quét.
const decode = (page, png) => page.evaluate(async source => {
  const { default: jsQR } = await import('/node_modules/jsqr/dist/jsQR.js').then(module => module.default ? module : { default: window.jsQR })
  const image = new Image(); image.src = source; await image.decode()
  const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0)
  return jsQR(context.getImageData(0, 0, image.width, image.height).data, image.width, image.height)?.data
}, `data:image/png;base64,${Buffer.from(png).toString('base64')}`)

async function openQr(page) {
  await page.goto('/#/app/attendance?course=WEB301')
  await expect(page.getByRole('button', { name: 'Mở mã QR', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Mở mã QR', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Điểm danh bằng mã QR' })).toBeVisible()
}
async function studentLogin(page) {
  await page.getByLabel(/^Email/).fill('sv1@test.local'); await page.getByLabel(/^Mật khẩu/).fill('matkhau')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

test('QR giảng viên: mã quét được, tự đổi, hiện người vừa điểm danh và đóng được phiên', async ({ page }, info) => {
  const state = await fixture(page); await login(page); await openQr(page)
  const image = page.getByRole('img', { name: /^Mã QR điểm danh môn/ })
  await expect(image).toBeVisible()
  const first = await decode(page, await image.screenshot())
  expect(first).toMatch(/^http:\/\/127\.0\.0\.1:5187\/#\/app\/qr\?code=IRIQR1\./)
  state.checkins.push({ student_id: 'SV002', subject_id: 'WEB301', checkin_date: '2026-12-30', checkin_time: '08:03:00', checkin_id: 1 })
  await expect(page.getByText('1/30')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Sinh viên vừa điểm danh' })).toContainText('Sinh viên kiểm thử 02')
  expect(await decode(page, await image.screenshot())).not.toBe(first)
  await expect(page.getByText('Điện thoại chưa mở được mã này')).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('qr-giang-vien.png'), fullPage: true })
  await page.getByRole('button', { name: 'Đóng mã QR' }).click()
  await expect(page.getByRole('button', { name: 'Mở mã QR', exact: true })).toBeVisible()
  expect(state.writes.filter(row => row.path.includes('/qr/')).at(-1).path).toMatch(/\/close$/)
  expect(state.violations).toEqual([])
})

test('QR giảng viên: ngoài giờ học báo rõ, mất mạng thì tự nối lại', async ({ page }) => {
  const state = await fixture(page); await login(page)
  state.qrErrors['/attendance/qr/sessions'] = { status: 409, code: 'NOT_CLASS_TIME', message: 'Not class time' }
  await openQr(page)
  await expect(page.getByText(/Chưa tới giờ điểm danh của môn này/)).toBeVisible()
  state.qrErrors = {}
  await page.getByRole('button', { name: 'Mở lại mã QR' }).click()
  await expect(page.getByRole('img', { name: /^Mã QR/ })).toBeVisible()
  state.qrErrors['/attendance/qr/sessions'] = { status: 502, code: 'BAD', message: 'x' }
  await expect(page.getByText('Mất kết nối server, đang thử lại…')).toBeVisible({ timeout: 8000 })
  state.qrErrors = {}
  await expect(page.getByText('Mất kết nối server, đang thử lại…')).toHaveCount(0, { timeout: 8000 })
})

test('QR sinh viên: mở từ camera điện thoại, đăng nhập, đủ 3 bước rồi mới gửi ảnh', async ({ page, browserName }, info) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome.')
  test.setTimeout(60000)
  await fullCameraFixture(page, { diagnostics: false })
  await page.route('**/liveness-api/api/v1/ai/anti-spoof', route => route.fulfill({ json: { success: true, result: { is_real: true, real_score: .83, spoof_score: .12 } } }))
  const state = await fixture(page); state.student = student
  state.qrErrors['/student/me/qr-checkin'] = { status: 422, code: 'FACE_NOT_MATCHED', message: 'Face not matched', details: { attempts_left: 4 } }
  await page.goto(`/#/app/qr?code=${qrCode(100)}`)
  await expect(page.getByText('Đăng nhập tài khoản sinh viên để điểm danh')).toBeVisible()
  await studentLogin(page)
  await expect(page.getByRole('heading', { name: 'Quét khuôn mặt' })).toBeVisible()
  expect(page.url()).not.toContain('IRIQR1')
  // Thanh trên của khung không che tiêu đề và thời gian còn lại.
  const bar = await page.locator('.portal-appbar').boundingBox()
  await expect.poll(async () => (await page.getByRole('heading', { name: 'Quét khuôn mặt' }).boundingBox()).y).toBeGreaterThanOrEqual(bar.y + bar.height)
  expect(state.writes.find(row => row.path === '/student/me/qr-scan').body).toEqual({ code: qrCode(100) })
  await page.screenshot({ path: info.outputPath('qr-sinh-vien-quet-mat.png') })
  await startFull(page); await completeActive(page, expect)
  await expect(page.getByText('Khuôn mặt không khớp với tài khoản. Còn 4 lần thử.')).toBeVisible({ timeout: 15000 })
  state.qrErrors = {}
  // Vé còn hạn: quét lại mặt, không phải quét lại mã.
  await page.getByRole('button', { name: /Bắt đầu|Thử lại|Xác thực lại|Chụp lại/ }).first().click(); await completeActive(page, expect)
  await expect(page.getByRole('heading', { name: 'Đã điểm danh' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Ghi nhận lúc 08:05:00, ngày 30/12/2026.')).toBeVisible()
  await page.screenshot({ path: info.outputPath('qr-sinh-vien-xong.png'), fullPage: true })
  const sent = state.writes.filter(row => row.path === '/student/me/qr-checkin')
  expect(sent).toHaveLength(2)
  expect(Object.keys(sent[0].fields).sort()).toEqual(['image', 'ticket'])
  expect(state.violations).toEqual([])
  expect(await noOverflow(page)).toBe(true)
})

test('QR sinh viên: mã cũ thì quét lại bằng camera trong trang; tab mới không phải đăng nhập lại', async ({ page, context }, info) => {
  const state = await fixture(page); state.student = student; state.qrAlready = true
  state.qrErrors['/student/me/qr-scan'] = { status: 410, code: 'QR_EXPIRED', message: 'Qr expired' }
  await page.goto(`/#/app/qr?code=${qrCode(1)}`); await studentLogin(page)
  await expect(page.getByText('Mã QR đã đổi. Quét lại mã đang hiện trên màn hình lớp.')).toBeVisible()
  await page.screenshot({ path: info.outputPath('qr-sinh-vien-bat-dau.png'), fullPage: true })

  state.qrErrors = {}
  // Camera giả phát đúng mã QR của màn giảng viên, vẽ bằng cùng thư viện.
  await page.evaluate(async text => {
    const { default: qrcode } = await import('/node_modules/qrcode-generator/dist/qrcode.mjs')
    const code = qrcode(0, 'L'); code.addData(text); code.make()
    const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720
    const context = canvas.getContext('2d'), count = code.getModuleCount(), cell = Math.floor(560 / count)
    const paint = () => {
      context.fillStyle = '#ddd'; context.fillRect(0, 0, 1280, 720)
      context.fillStyle = '#000'
      for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (code.isDark(row, col)) context.fillRect(360 + col * cell, 80 + row * cell, cell, cell)
    }
    window.setInterval(paint, 50); paint()
    window.scanTracks = []
    navigator.mediaDevices.getUserMedia = async options => { window.scanOptions = options; const stream = canvas.captureStream(20); window.scanTracks.push(...stream.getTracks()); return stream }
  }, `https://web.test/#/app/qr?code=${qrCode(200)}`)
  await page.getByRole('button', { name: 'Quét mã QR', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đã điểm danh' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Bạn đã được điểm danh buổi này từ trước', { exact: false })).toBeVisible()
  expect(state.writes.filter(row => row.path === '/student/me/qr-scan').at(-1).body).toEqual({ code: qrCode(200) })
  const camera = await page.evaluate(() => ({ facing: window.scanOptions.video.facingMode, ended: window.scanTracks.every(track => track.readyState === 'ended') }))
  expect(camera).toEqual({ facing: { ideal: 'environment' }, ended: true })

  const next = await context.newPage(); const second = await fixture(next); second.student = student; second.qrAlready = true
  await next.goto(`/#/app/qr?code=${qrCode(201)}`)
  await expect(next.getByRole('heading', { name: 'Đã điểm danh' })).toBeVisible()
})
