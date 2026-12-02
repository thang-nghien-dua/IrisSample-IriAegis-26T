import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { fixture, login } from './server-fixture.js'

const evidenceDir = path.resolve('BAO-CAO-KIEM-THU-ISSUE-9', 'anh')

async function capture(page, testInfo, name) {
  await mkdir(evidenceDir, { recursive: true })
  await page.screenshot({
    path: path.join(evidenceDir, `${testInfo.project.name}-${name}.png`),
    fullPage: true,
  })
}

test('Issue #9 - đăng nhập và ghi nhận lỗi tạo tài khoản giảng viên', async ({ page }) => {
  const state = await fixture(page)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Môn học phụ trách' })).toBeVisible()

  await page.goto('/#/app/admins')
  await page.getByRole('button', { name: 'Thêm quản trị viên', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Họ tên', { exact: false }).fill('Giảng viên Issue 9')
  await dialog.getByLabel('Email', { exact: false }).fill('issue9.teacher@test.local')
  await dialog.getByLabel('Mã giảng viên', { exact: false }).fill('GV_ISSUE9')
  await dialog.getByLabel('Mật khẩu ban đầu', { exact: false }).fill('Issue9123!')
  await dialog.getByLabel('Nhập lại mật khẩu', { exact: false }).fill('Issue9123!')
  await dialog.getByRole('button', { name: 'Lưu quản trị viên', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('confirm_password')
  await capture(page, test.info(), 'account-register-error')
  expect(state.violations.some(value => value.includes('confirm_password'))).toBe(true)
})

test('Issue #9 - tạo, sửa, xem danh sách và xóa môn học', async ({ page }) => {
  await fixture(page)
  await login(page)
  await page.goto('/#/app/courses')

  await page.getByRole('button', { name: 'Thêm môn học', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Mã môn học', { exact: false }).fill('ISSUE9')
  await dialog.getByLabel('Tên môn học', { exact: false }).fill('Môn học Issue 9')
  await dialog.getByLabel('Lịch học', { exact: false }).fill('Thứ 4 (09:00 - 11:00)')
  await dialog.getByLabel('Mã giảng viên phụ trách', { exact: false }).fill('ADM1')
  await dialog.getByLabel('Trạng thái môn', { exact: false }).fill('ASSIGNED')
  await dialog.getByRole('button', { name: 'Lưu môn học', exact: true }).click()

  await expect(page.getByRole('link', { name: 'Môn học Issue 9', exact: true })).toBeVisible()
  await capture(page, test.info(), 'course-created-list')

  await page.getByRole('button', { name: 'Sửa ISSUE9', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Tên môn học', { exact: false }).fill('Môn học Issue 9 đã sửa')
  await dialog.getByRole('button', { name: 'Lưu môn học', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Môn học Issue 9 đã sửa', exact: true })).toBeVisible()

  await page.getByRole('searchbox').fill('Môn học Issue 9 đã sửa')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Môn học Issue 9 đã sửa', exact: true })).toBeVisible()
  await capture(page, test.info(), 'course-edited-search')

  await page.getByRole('button', { name: 'Xóa ISSUE9', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Không tìm thấy kết quả' })).toBeVisible()
})

test('Issue #9 - ghi danh và bỏ sinh viên khỏi môn học', async ({ page }) => {
  const state = await fixture(page)
  state.memberships.get('WEB301').delete('SV030')
  await login(page)
  await page.goto('/#/app/courses/WEB301')

  await page.getByRole('button', { name: 'Ghi danh sinh viên', exact: true }).click()
  await page.getByLabel('Mã sinh viên đã có', { exact: false }).fill('SV030')
  await page.getByRole('button', { name: 'Ghi danh', exact: true }).click()
  await page.getByRole('searchbox').fill('SV030')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  const roster = page.getByRole('table', { name: 'Sinh viên trong môn' })
  const enrolled = roster.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 30' })
  await expect(enrolled).toBeVisible()
  await capture(page, test.info(), 'enrollment-added')

  await enrolled.getByRole('button', { name: 'Bỏ khỏi môn', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Bỏ khỏi môn', exact: true }).click()
  await expect(roster.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 30' })).toHaveCount(0)
  expect(state.memberships.get('WEB301').has('SV030')).toBe(false)
  await capture(page, test.info(), 'enrollment-removed')
})
