import { URL } from 'node:url'
import { expect, test } from '@playwright/test'
import { actor, fixture, login } from './server-fixture.js'

async function open(page, path) {
  await login(page)
  await page.goto(path)
}
const lecturers = Array.from({ length: 130 }, (_, index) => ({ ...actor, admin_id: `GV${String(index + 1).padStart(3, '0')}`, full_name: `Giảng viên ${index + 1}`, email: `gv${index + 1}@test.local`, role: 'ADMIN' }))

test('BUG-SUB-024: mã giảng viên không tồn tại bị chặn và báo ngay tại ô nhập', async ({ page }) => {
  const state = await fixture(page)
  state.admins.push(lecturers[0])
  await page.route('**/api/v1/admins/GV999999', route => route.fulfill({ status: 404, json: { error: { code: 'ADMIN_NOT_FOUND', message: 'Không tìm thấy' } } }))
  await open(page, '/#/app/courses')
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  const dialog = page.getByRole('dialog'), instructor = dialog.getByLabel('Mã giảng viên phụ trách')
  const save = dialog.getByRole('button', { name: 'Lưu môn học', exact: true })
  await expect(dialog.getByLabel('Mã môn học')).toHaveValue('WEB301')
  const writes = () => state.writes.filter(item => item.path === '/subjects/WEB301')

  await instructor.fill('GV999999')
  await save.click()
  await expect(dialog.getByText('Mã giảng viên không tồn tại. Vui lòng kiểm tra lại.')).toBeVisible()
  await expect(instructor).toBeFocused()
  await instructor.fill('')
  await save.click()
  await expect(dialog.getByText(/Không thể bỏ trống giảng viên/)).toBeVisible()
  expect(writes()).toEqual([])

  await instructor.fill(' GV001 ')
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(writes()[0].body.instructor_id).toBe('GV001')
})

test('BUG-SUB-025: trạng thái môn chỉ chọn được giá trị hợp lệ', async ({ page }) => {
  const state = await fixture(page)
  state.subjects[0].subject_status = 'ABC123'
  await open(page, '/#/app/courses')
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  const dialog = page.getByRole('dialog'), status = dialog.getByLabel('Trạng thái môn')
  const save = dialog.getByRole('button', { name: 'Lưu môn học', exact: true })
  await expect(status.locator('option')).toHaveCount(4)
  await save.click()
  await expect(dialog.getByText(/Trạng thái không hợp lệ/)).toBeVisible()
  expect(state.writes.filter(item => item.method === 'PUT')).toEqual([])
  await status.selectOption('UNASSIGNED')
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(state.subjects[0].subject_status).toBe('UNASSIGNED')
})

test('BUG-WEB-ADM-006: lọc vai trò đúng cả khi server bỏ qua tham số role', async ({ page }) => {
  const state = await fixture(page)
  state.admins.push(...lecturers)
  await page.route(/\/api\/v1\/admins\?/, route => {
    const params = new URL(route.request().url()).searchParams, offset = Number(params.get('offset')), limit = Number(params.get('limit'))
    return route.fulfill({ json: { items: state.admins.slice(offset, offset + limit), total: state.admins.length, limit, offset } })
  })
  await open(page, '/#/app/admins')
  await page.getByText('Lọc và sắp xếp', { exact: true }).click()
  const filter = page.getByLabel('Lọc vai trò', { exact: true })
  await filter.selectOption('ADMIN')
  await expect(page.getByText('1–25 / 130')).toBeVisible()
  await expect(page.getByRole('link', { name: actor.full_name, exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sau', exact: true }).click()
  await expect(page.getByText('26–50 / 130')).toBeVisible()
  await filter.selectOption('SUPER_ADMIN')
  await expect(page.getByText('1–1 / 1')).toBeVisible()
  await expect(page.getByRole('link', { name: actor.full_name, exact: true })).toBeVisible()
})
