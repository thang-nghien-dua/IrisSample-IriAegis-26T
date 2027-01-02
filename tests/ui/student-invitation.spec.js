import { test, expect } from '@playwright/test'
import { fixture, login } from './server-fixture.js'

async function createStudent(page, id, email) {
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(/Mật khẩu/)).toHaveCount(0)
  await expect(dialog.getByText('Tài khoản và mật khẩu đăng nhập sẽ được gửi về email này.', { exact: false })).toBeVisible()
  await dialog.getByLabel('Mã sinh viên', { exact: false }).fill(id)
  await dialog.getByLabel('Họ tên', { exact: false }).fill('Nguyễn Minh Anh')
  if (email) await dialog.getByLabel(/^Email/).fill(email)
  return dialog
}

test('thêm sinh viên: báo rõ email tài khoản đã gửi được hay chưa', async ({ page }, info) => {
  const state = await fixture(page); await login(page)
  await page.goto('/#/app/students')
  const open = page.getByRole('button', { name: 'Thêm sinh viên', exact: true }), save = page.getByRole('button', { name: 'Lưu sinh viên' })

  state.invitationStatus = 'sent'
  await open.click()
  await createStudent(page, 'SV901', 'an@test.local')
  await page.screenshot({ path: info.outputPath('form.png'), animations: 'disabled' })
  await save.click()
  await expect(page.getByText('Tài khoản và mật khẩu đăng nhập đã được gửi tới an@test.local.')).toBeVisible()
  await page.screenshot({ path: info.outputPath('sent.png'), animations: 'disabled' })
  expect(state.writes.find(row => row.path === '/students').body).not.toHaveProperty('checkin_password')

  state.invitationStatus = 'mail_failed'
  await open.click()
  await createStudent(page, 'SV902', 'binh@test.local')
  await save.click()
  await expect(page.getByText('không gửi được email tới binh@test.local', { exact: false })).toBeVisible()
  await expect(page.getByText('Đã gửi email tài khoản')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('failed.png'), animations: 'disabled' })
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true)
  expect(state.violations).toEqual([])
})

test('tạo sinh viên trong trang môn học cũng báo kết quả tài khoản', async ({ page }) => {
  const state = await fixture(page); await login(page)
  state.invitationStatus = 'no_email'
  await page.goto('/#/app/courses/WEB301')
  await page.getByRole('button', { name: 'Tạo sinh viên mới', exact: true }).click()
  await createStudent(page, 'SV903')
  await page.getByRole('button', { name: 'Lưu sinh viên' }).click()
  await expect(page.getByText('Chưa tạo tài khoản đăng nhập')).toBeVisible()
  expect(state.violations).toEqual([])
})
