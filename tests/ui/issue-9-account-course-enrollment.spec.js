import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { URL } from 'node:url'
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

test('Issue #9 - phát hiện lệch OpenAPI Web và payload tạo tài khoản theo routes.py', async ({ page }) => {
  const state = await fixture(page)
  await login(page)
  await expect(page.getByRole('heading', { name: 'Môn học phụ trách' })).toBeVisible()

  await page.goto('/#/app/admins')
  let registerBody
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/v1/auth/register') registerBody = request.postDataJSON()
  })
  await page.getByRole('button', { name: 'Thêm tài khoản', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Họ tên', { exact: false }).fill('Giảng viên Kiểm Thử')
  await dialog.getByLabel('Email', { exact: false }).fill('issue9.teacher@test.local')
  await dialog.getByLabel('Mã giảng viên', { exact: false }).fill('GV_ISSUE9')
  await dialog.getByLabel('Mật khẩu ban đầu', { exact: false }).fill('Issue9123!')
  await dialog.getByLabel('Nhập lại mật khẩu', { exact: false }).fill('Issue9123!')
  await dialog.getByRole('button', { name: 'Lưu tài khoản', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('confirm_password')
  await capture(page, test.info(), 'account-register-error')
  expect(registerBody).toMatchObject({
    email: 'issue9.teacher@test.local',
    password: 'Issue9123!',
    confirm_password: 'Issue9123!',
    full_name: 'Giảng viên Kiểm Thử',
    admin_code: 'GV_ISSUE9',
    role: 'ADMIN',
  })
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
  await dialog.getByLabel('Giảng viên phụ trách', { exact: true }).click()
  await dialog.getByRole('option', { name: /ADM1/ }).click()
  await dialog.getByLabel('Trạng thái môn', { exact: false }).selectOption('ASSIGNED')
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
  const rosterReload = page.waitForResponse(response => {
    const url = new URL(response.url())
    return response.request().method() === 'GET'
      && url.pathname === '/api/v1/subjects/WEB301/students'
      && !url.searchParams.has('q')
  })
  await page.getByRole('button', { name: 'Ghi danh', exact: true }).click()
  await rosterReload
  await page.getByRole('searchbox').fill('SV030')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  const roster = page.getByRole('table', { name: 'Sinh viên trong môn' })
  const enrolled = roster.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 30' })
  await expect(enrolled).toBeVisible()
  await capture(page, test.info(), 'enrollment-added')

  await enrolled.getByRole('button', { name: 'Hủy ghi danh', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy ghi danh', exact: true }).click()
  await expect(roster.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 30' })).toHaveCount(0)
  expect(state.memberships.get('WEB301').has('SV030')).toBe(false)
  await capture(page, test.info(), 'enrollment-removed')
})

test('Issue #9 - không gửi bộ lọc chưa được routes.py triển khai', async ({ page }) => {
  await fixture(page)
  const requests = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/subjects' || /^\/api\/v1\/subjects\/[^/]+\/students$/.test(url.pathname)) {
      requests.push(url)
    }
  })

  await login(page)
  await page.goto('/#/app/courses')
  await expect(page.getByRole('table', { name: 'Môn học' })).toBeVisible()
  await expect(page.getByLabel('Trạng thái môn', { exact: true })).toHaveCount(0)
  expect(requests.find(url => url.pathname === '/api/v1/subjects').searchParams.has('status')).toBe(false)

  await page.goto('/#/app/courses/WEB301')
  await expect(page.getByRole('table', { name: 'Sinh viên trong môn' })).toBeVisible()
  await expect(page.getByText('Sắp xếp danh sách', { exact: true })).toHaveCount(0)
  const enrollmentRequest = requests.find(url => url.pathname === '/api/v1/subjects/WEB301/students')
  expect(enrollmentRequest.searchParams.has('sort')).toBe(false)
})
