/* global window */
import fs from 'node:fs'
import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { BACKUP_FILE, fixture, login, png } from './server-fixture.js'

const teacher = { admin_id: 'ADM2', full_name: 'Trần Giảng Viên', email: 'gv@test.local', role: 'ADMIN', admin_code: 'GV02', is_active: true, has_face_embedding: false }
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

test('môn học gửi số tín chỉ dạng số, mô tả; để trống khi sửa thì gửi null', async ({ page }) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/courses')
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  await page.getByLabel('Lịch học', { exact: true }).fill('')
  await page.getByLabel('Số tín chỉ', { exact: true }).fill('3')
  await page.getByLabel('Mô tả', { exact: true }).fill('Học React')
  await page.getByRole('button', { name: 'Lưu môn học', exact: true }).click()
  await expect(page.getByText('Đã lưu lên server.')).toBeVisible()
  expect(state.writes.at(-1).body).toMatchObject({ credits: 3, description: 'Học React' })
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  await page.getByLabel('Số tín chỉ', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Lưu môn học', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(state.writes.at(-1).body.credits).toBeNull()
  expect(state.violations).toEqual([])
})

test('lớp sinh viên lưu được và hiện ở danh sách, hồ sơ', async ({ page }) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Sửa SV001', exact: true }).click()
  await page.getByLabel(/^Họ tên/).fill('Trần An') // Tên trong fixture có chữ số nên không qua kiểm tra.
  await page.getByLabel('Lớp', { exact: true }).fill('22DTHD1')
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(page.getByRole('columnheader', { name: 'Lớp', exact: true })).toBeVisible()
  await expect(page.locator('td[data-column="class_name"]', { hasText: '22DTHD1' })).toBeVisible()
  await expect(page.getByText('MSSV: SV001', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('students-class-column.png') })
  await page.goto('/#/app/students/SV001'); await expect(page.getByText('22DTHD1', { exact: true })).toBeVisible()
  expect(state.violations).toEqual([])
})

test('quản trị viên: chỉ gửi trường đã đổi, không tự xóa, báo lỗi hạ quyền cuối cùng, xóa có xác nhận', async ({ page }, info) => {
  const state = await fixture(page); state.admins.push({ ...teacher }); await login(page); await page.goto('/#/app/admins')
  await expect(page.getByRole('button', { name: 'Sửa ADM1', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xóa ADM1', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sửa ADM2', exact: true }).click()
  // Mã tài khoản hiện để đối chiếu nhưng không sửa được (server chặn đổi admin_id).
  await expect(page.getByLabel('Mã tài khoản', { exact: true })).toBeDisabled()
  await expect(page.getByLabel('Mã tài khoản', { exact: true })).toHaveValue('ADM2')
  await page.screenshot({ path: info.outputPath('admin-edit-form.png') })
  await page.getByLabel('Cho phép đăng nhập', { exact: true }).uncheck()
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(page.getByText('Đã khóa', { exact: true })).toBeVisible()
  expect(state.writes.at(-1)).toMatchObject({ method: 'PUT', path: '/admins/ADM2', body: { is_active: false } })
  expect(Object.keys(state.writes.at(-1).body)).toEqual(['is_active'])
  await page.getByRole('button', { name: 'Sửa ADM1', exact: true }).click()
  await page.getByLabel('Vai trò', { exact: true }).selectOption('ADMIN')
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  const roleConfirm = page.getByRole('dialog', { name: 'Đổi vai trò của Lê Huy Hoàng?' })
  await expect(roleConfirm).toContainText('Quản trị hệ thống → Giảng viên')
  expect(state.writes.filter(write => write.path === '/admins/ADM1')).toHaveLength(0)
  await roleConfirm.getByRole('button', { name: 'Đổi vai trò', exact: true }).click()
  await expect(roleConfirm.getByRole('alert')).toContainText('SUPER_ADMIN hoạt động cuối cùng')
  await roleConfirm.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.getByRole('dialog', { name: 'Sửa hồ sơ của tôi' }).getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.getByRole('button', { name: 'Xóa ADM2', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByText('Trần Giảng Viên')).toHaveCount(0)
  expect(state.violations).toEqual([])
})

test('khuôn mặt quản trị viên: đăng ký bằng ảnh, khớp và không khớp', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Cần camera giả của Chrome.')
  await page.addInitScript(() => {
    /* global navigator, document, setInterval */
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
      const context = canvas.getContext('2d'); setInterval(() => context.fillRect(0, 0, 640, 480), 50)
      return canvas.captureStream(20)
    }
  })
  const state = await fixture(page); state.admins.push({ ...teacher }); await login(page); await page.goto('/#/app/admins/ADM2')
  await page.getByRole('button', { name: 'Đăng ký khuôn mặt', exact: true }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'mat.png', mimeType: 'image/png', buffer: png })
  await page.getByRole('button', { name: 'Lưu khuôn mặt', exact: true }).click()
  await expect(page.getByText('Đã đăng ký khuôn mặt.', { exact: true }).first()).toBeVisible()
  const verify = async () => {
    await page.getByRole('button', { name: 'Chụp ảnh', exact: true }).click()
    await page.getByRole('button', { name: 'Xác thực ảnh này', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Xác thực khuôn mặt', exact: true }).click(); await verify()
  await expect(page.getByText('Khuôn mặt khớp', { exact: true })).toBeVisible()
  state.faceVerify = { code: 'FACE_VERIFICATION_FAILED', message: 'model=mbf', details: { score: 0.12, threshold: 0.4 } }
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click(); await verify()
  await expect(page.getByText('Khuôn mặt không khớp', { exact: true })).toBeVisible()
  await expect(page.getByText('Độ giống 0.12, cần từ 0.40.')).toBeVisible()
  expect(state.violations).toEqual([])
})

test('sao lưu: tạo, tải nguyên bản, khôi phục phải gõ xác nhận, khôi phục từ file, xóa', async ({ page }, info) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/backups')
  await page.getByRole('button', { name: 'Tạo bản sao lưu', exact: true }).click()
  await page.getByLabel('Ghi chú (tùy chọn)', { exact: true }).fill('Trước kỳ thi')
  await page.getByRole('button', { name: 'Sao lưu', exact: true }).click()
  await expect(page.getByText('20:15 ngày 22/12/2026')).toBeVisible()
  expect(await noOverflow(page)).toBe(true); await page.screenshot({ path: info.outputPath('backups.png'), fullPage: true })
  const waiting = page.waitForEvent('download')
  await page.getByRole('button', { name: /^Tải về/ }).click()
  expect(fs.readFileSync(await (await waiting).path(), 'utf8')).toBe(BACKUP_FILE)
  const dialog = page.getByRole('dialog'), confirm = dialog.getByRole('button', { name: 'Khôi phục', exact: true })
  await page.getByRole('button', { name: /^Khôi phục bkp/ }).click()
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel(/^Gõ/).press('Enter'); expect(state.restored).toEqual([])
  await dialog.getByLabel(/^Gõ/).fill('khôi phục'); await confirm.click()
  await expect(page.getByText(/^Đã khôi phục 32 bản ghi/)).toBeVisible()
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'sai.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByText('File này không phải bản sao lưu của hệ thống.')).toBeVisible()
  await input.setInputFiles({ name: 'dung.json', mimeType: 'application/json', buffer: Buffer.from(BACKUP_FILE) })
  await dialog.getByLabel(/^Gõ/).fill('KHOI PHUC'); await confirm.click()
  await expect(dialog).toHaveCount(0)
  expect(state.restored).toEqual([state.backups[0].backup_id, 'file'])
  await page.getByRole('button', { name: /^Xóa bkp/ }).click()
  await dialog.getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByText('Chưa có bản sao lưu', { exact: true })).toBeVisible()
  expect(state.violations).toEqual([])
})

test('giảng viên không vào được trang sao lưu, sửa hồ sơ mình không thấy vai trò', async ({ page }) => {
  const state = await fixture(page); state.actor = { ...teacher, has_face_embedding: true }; state.admins = [{ ...state.actor }]; await login(page)
  await expect(page.getByRole('link', { name: 'Sao lưu & khôi phục' })).toHaveCount(0)
  await page.goto('/#/app/backups'); await expect(page.getByText('Chỉ Quản trị hệ thống được sao lưu và khôi phục')).toBeVisible()
  await page.goto('/#/app/profile'); await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ', exact: true }).click()
  await expect(page.getByLabel('Vai trò', { exact: true })).toHaveCount(0)
  await page.getByLabel('Số điện thoại', { exact: true }).fill('0912 345 678')
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(page.getByText('0912345678', { exact: true })).toBeVisible()
  expect(state.writes.at(-1).body).toEqual({ phone: '0912345678' })
})
