import { URL } from 'node:url'
import { expect, test } from '@playwright/test'
import { actor, fixture, login } from './server-fixture.js'

async function open(page, path) {
  await login(page)
  await page.goto(path)
}
const lecturers = Array.from({ length: 130 }, (_, index) => ({ ...actor, admin_id: `GV${String(index + 1).padStart(3, '0')}`, full_name: `Giảng viên ${index + 1}`, email: `gv${index + 1}@test.local`, role: 'ADMIN' }))

test('BUG-SUB-024: chọn giảng viên từ danh sách có tên và mã, không gõ mã tay', async ({ page }) => {
  const state = await fixture(page)
  state.admins.push(...lecturers, { ...lecturers[0], admin_id: 'ADM_x1', admin_code: 'N5-07', full_name: 'Đỗ Thị Hằng', email: 'hang@test.local' })
  await open(page, '/#/app/courses')
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  const dialog = page.getByRole('dialog'), instructor = dialog.getByLabel('Giảng viên phụ trách', { exact: true })
  const options = dialog.getByRole('listbox', { name: 'Danh sách giảng viên' }).getByRole('option'), save = dialog.getByRole('button', { name: 'Lưu môn học', exact: true })
  const writes = () => state.writes.filter(item => item.path === '/subjects/WEB301')
  await expect(instructor).toHaveValue('Lê Huy Hoàng · ADM1')

  // Mở ra là thấy đủ danh sách, kể cả người ở trang sau của server.
  await instructor.click()
  await expect(options).toHaveCount(132)
  await expect(dialog.getByRole('option', { name: 'Bỏ chọn giảng viên' })).toHaveCount(0)
  await instructor.fill('khong-co')
  await expect(dialog.getByText('Không có giảng viên nào khớp')).toBeVisible()
  await instructor.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(instructor).toHaveValue('Lê Huy Hoàng · ADM1')

  // Tìm không dấu hoặc theo mã giảng viên, nhưng gửi lên server là mã tài khoản.
  for (const text of ['do thi hang', 'n5-07']) {
    await instructor.fill(text)
    await expect(options).toHaveText(['Đỗ Thị HằngADM_x1 · Mã GV N5-07'])
  }
  await page.screenshot({ path: test.info().outputPath('instructor-search.png') })
  await instructor.press('Enter')
  await expect(instructor).toHaveValue('Đỗ Thị Hằng · ADM_x1')

  // Tài khoản vừa bị xóa: báo ngay tại ô, chưa ghi gì lên server.
  await page.route('**/api/v1/admins/ADM_x1', route => route.fulfill({ status: 404, json: { error: { code: 'ADMIN_NOT_FOUND', message: 'Không tìm thấy' } } }))
  await save.click()
  await expect(dialog.getByText(/không còn tồn tại/)).toBeVisible()
  await expect(instructor).toBeFocused()
  expect(writes()).toEqual([])

  await instructor.click()
  await page.screenshot({ path: test.info().outputPath('instructor-list.png') })
  await dialog.getByRole('option', { name: /^Giảng viên 1\s*GV001$/ }).click()
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(writes()[0].body.instructor_id).toBe('GV001')
})

test('ô giảng viên báo mã cũ không có tài khoản và tải lại được khi lỗi', async ({ page }) => {
  const state = await fixture(page)
  state.subjects[0].instructor_id = 'ADM_001'
  let fail = true
  await page.route(/\/api\/v1\/admins\?/, route => fail ? route.fulfill({ status: 503, json: { error: { message: 'Server đang bận.', code: 'TEMPORARY' } } }) : route.fallback())
  await open(page, '/#/app/courses')
  await page.getByRole('button', { name: 'Sửa WEB301', exact: true }).click()
  const dialog = page.getByRole('dialog'), instructor = dialog.getByLabel('Giảng viên phụ trách', { exact: true })
  await expect(instructor).toHaveValue('ADM_001')
  await instructor.click()
  await expect(dialog.getByText('Server đang bận.')).toBeVisible()
  fail = false
  await dialog.getByRole('button', { name: 'Thử lại' }).click()
  await expect(dialog.getByText(/không có trong danh sách tài khoản/)).toBeVisible()
  await dialog.getByRole('option', { name: /ADM1/ }).click()
  await expect(dialog.getByText(/không có trong danh sách tài khoản/)).toHaveCount(0)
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
