/* global localStorage, window, document, sessionStorage */
import { test, expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { URL } from 'node:url'

import { actor, fixture, login, png } from './server-fixture.js'

test('server: login/restore, CRUD đúng payload, 204, giữ tìm kiếm khi quay lại', async ({ page }, info) => {
  const state = await fixture(page); await login(page)
  await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Thêm sinh viên', exact: true }).click()
  await page.screenshot({ path: info.outputPath('student-form.png'), fullPage: false })
  await page.getByLabel('Mã sinh viên', { exact: false }).fill('SV999'); await page.getByLabel('Họ tên', { exact: false }).fill('Nguyễn Minh Anh')
  await page.getByRole('button', { name: 'Lưu sinh viên' }).click()
  await expect(page.getByText('Đã tạo hồ sơ sinh viên. Vui lòng ghi danh vào môn học để sinh viên hiển thị trong danh sách giảng viên.')).toBeVisible()
  const create = state.writes.find(row => row.path === '/students'); expect(create.body.student_id).toBe('SV999'); expect(create.body).not.toHaveProperty('id'); expect(create.body).not.toHaveProperty('photo')
  await page.getByRole('searchbox').fill('Minh Anh'); await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Nguyễn Minh Anh', exact: true })).toHaveAttribute('href', /return=.*q%3DMinh/);
  await page.getByRole('link', { name: 'Nguyễn Minh Anh', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Thông tin sinh viên', exact: true })).toBeVisible()
  await expect(page.locator('.server-student-profile')).toContainText('SV999')
  await expect(page.locator('.server-student-profile')).toContainText('Nguyễn Minh Anh')
  await expect(page.getByRole('button', { name: 'Sửa thông tin', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Xem / cập nhật ảnh', exact: true })).toHaveCount(0)
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if ([390, 1440].includes(width)) await page.screenshot({ path: info.outputPath(`student-detail-${width}.png`), animations: 'disabled' })
  }
  await page.getByRole('link', { name: '← Sinh viên' }).click(); await expect(page.getByRole('searchbox')).toHaveValue('Minh Anh')
  await expect(page.getByRole('button', { name: 'Sửa SV999', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Sửa SV999', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Cập nhật thông tin' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeVisible()
  await expect(page.getByText('Chưa có ảnh', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  const photoFileField = page.getByLabel('Hoặc chọn ảnh JPEG / PNG', { exact: true })
  await photoFileField.scrollIntoViewIfNeeded()
  await expect(photoFileField).toBeInViewport({ ratio: 0.5 })
  await page.screenshot({ path: info.outputPath('student-edit-390.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: info.outputPath('student-edit-1440.png'), animations: 'disabled' })
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.reload(); await expect(page.getByRole('searchbox')).toHaveValue('Minh Anh')
  await page.getByRole('button', { name: 'Xóa SV999', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Xóa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Không tìm thấy kết quả' })).toBeVisible()
})

test('server: tải ảnh hồ sơ bằng API và gửi ảnh mới cùng thông tin sinh viên', async ({ page }, info) => {
  const state = await fixture(page); await login(page)
  state.students[0].photo_path = 'stored.png'
  await page.goto('/#/app/students/SV001')
  const photo = page.getByRole('img', { name: 'Ảnh khuôn mặt của Sinh viên kiểm thử 01' })
  await expect(photo).toBeVisible()
  await expect.poll(() => photo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0)
  const initialViewport = page.viewportSize()
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await expect.poll(() => photo.evaluate(image => image.clientWidth)).toBeGreaterThan(200)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if ([390, 1440].includes(width)) await page.screenshot({ path: info.outputPath(`student-photo-detail-${width}.png`), animations: 'disabled' })
  }
  await page.setViewportSize(initialViewport)

  await page.getByRole('link', { name: '← Sinh viên' }).click()
  await page.getByRole('button', { name: 'Sửa SV001', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cập nhật thông tin' })
  await expect(dialog.getByRole('img', { name: 'Ảnh khuôn mặt của SV001' })).toBeVisible()
  await dialog.getByLabel('Họ tên', { exact: false }).fill('Minh Anh')
  await page.getByLabel('Hoặc chọn ảnh JPEG / PNG', { exact: true }).setInputFiles({
    name: 'face.png', mimeType: 'image/png', buffer: png,
  })
  const preview = dialog.getByRole('img', { name: 'Ảnh khuôn mặt xem trước' })
  await expect(preview).toBeVisible()
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await expect.poll(() => preview.evaluate(image => image.getBoundingClientRect().right <= window.innerWidth + 1)).toBe(true)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if ([390, 1440].includes(width)) await page.screenshot({ path: info.outputPath(`student-photo-edit-${width}.png`), animations: 'disabled' })
  }
  await page.setViewportSize(initialViewport)
  await dialog.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Đã cập nhật ảnh khuôn mặt và thông tin sinh viên.')
  await expect(dialog.getByRole('button', { name: 'Đã lưu', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await expect(dialog).toHaveCount(0)
  const update = state.writes.find(write => write.path === '/students/SV001' && write.method === 'PUT')
  expect(update.body).toContain('name="photo"')
  expect(update.body).toContain('name="full_name"')
  expect(update.body).not.toContain('name="photo_path"')
  expect(state.violations).toEqual([])
})

test('server: hồ sơ có photo_path nhưng server báo PHOTO_NOT_FOUND thì hiện Chưa có ảnh, lỗi khác vẫn cho thử lại', async ({ page }, info) => {
  const state = await fixture(page); await login(page)
  state.students[0].photo_path = 'mat-file.png'
  state.photoError = { status: 404, error: { code: 'PHOTO_NOT_FOUND', message: 'Không tìm thấy ảnh sinh viên.' } }
  await page.goto('/#/app/students/SV001')
  const profile = page.locator('.server-student-profile')
  await expect(profile.getByText('Chưa có ảnh', { exact: true })).toBeVisible()
  await expect(profile.getByRole('alert')).toHaveCount(0)

  await page.getByRole('link', { name: '← Sinh viên' }).click()
  await page.getByRole('button', { name: 'Sửa SV001', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cập nhật thông tin' })
  await expect(dialog.getByText('Chưa có ảnh', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Ảnh hiện tại', { exact: true })).toHaveCount(0)
  await expect(dialog.getByText('Không tìm thấy ảnh sinh viên.')).toHaveCount(0)
  await expect(dialog.getByText('Chọn ảnh mới nếu muốn thay ảnh cũ.')).toHaveCount(0)
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if ([390, 1440].includes(width)) await page.screenshot({ path: info.outputPath(`student-photo-missing-edit-${width}.png`), animations: 'disabled' })
  }
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click()

  state.photoError = { status: 500, error: { code: 'INTERNAL_SERVER_ERROR', message: 'Lỗi hệ thống nội bộ trên Server.' } }
  await page.getByRole('button', { name: 'Sửa SV001', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Lỗi hệ thống nội bộ trên Server.')
  state.photoError = null
  await dialog.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(dialog.getByRole('img', { name: 'Ảnh khuôn mặt của SV001' })).toBeVisible()
  expect(state.violations).toEqual([])
})

test('server: giảng viên phải chọn môn khi tạo sinh viên từ danh sách chung', async ({ page }, info) => {
  const state = await fixture(page); state.actor.role = 'ADMIN'; await login(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Thêm sinh viên', exact: true }).click()
  await page.screenshot({ path: info.outputPath('lecturer-student-create-subject.png'), animations: 'disabled' })
  await expect(page.getByLabel('Môn ghi danh', { exact: false })).toHaveAttribute('required', '')
  await page.getByLabel('Mã sinh viên', { exact: false }).fill('SV998')
  await page.getByLabel('Họ tên', { exact: false }).fill('Nguyễn Minh Khoa')
  await page.getByRole('button', { name: 'Lưu sinh viên' }).click()
  await expect(page.getByText('Chọn môn học để ghi danh sinh viên.')).toBeVisible()
  expect(state.writes.filter(row => row.path === '/students')).toHaveLength(0)
  await page.getByLabel('Môn ghi danh', { exact: false }).selectOption('WEB301')
  await page.getByRole('button', { name: 'Lưu sinh viên' }).click()
  await expect(page.getByText('Đã tạo sinh viên và ghi danh vào môn.', { exact: true })).toBeVisible()
  expect(state.writes.find(row => row.path === '/students').body.subject_id).toBe('WEB301')
  expect(state.violations).toEqual([])
})

test('server: chọn ngày học kỳ bằng date picker, hiển thị và gửi DD/MM/YYYY', async ({ page }, info) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/courses')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Thêm môn học', exact: true }).click()
  await page.getByLabel('Mã môn học').fill('DATE101')
  await page.getByLabel('Tên môn học').fill('Môn kiểm tra ngày')
  const start = page.getByLabel('Bắt đầu học kỳ'), end = page.getByLabel('Kết thúc học kỳ')
  await expect(start).toHaveAttribute('type', 'date')
  await start.fill('2026-09-01')
  await end.fill('2026-12-15')
  await expect(start.locator('..').locator('span')).toContainText('01/09/2026')
  await expect(end.locator('..').locator('span')).toContainText('15/12/2026')
  await expect(end).toHaveAttribute('min', '2026-09-01')
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1')
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`course-date-picker-${width}.png`) })
  }
  await page.getByRole('button', { name: 'Lưu môn học' }).click()
  const created = state.writes.find(write => write.path === '/subjects' && write.method === 'POST')
  expect(created.body.semester_start_date).toBe('01/09/2026')
  expect(created.body.semester_end_date).toBe('15/12/2026')

  await page.getByRole('button', { name: 'Sửa DATE101' }).click()
  await expect(page.getByLabel('Mã môn học')).toHaveValue('DATE101')
  await expect(page.getByLabel('Mã môn học')).toBeDisabled()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(start).toHaveValue('2026-09-01')
  await expect(start.locator('..').locator('span')).toContainText('01/09/2026')
  await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1')
  await end.fill('2026-12-20')
  await page.getByRole('button', { name: 'Lưu môn học' }).click()
  const updated = state.writes.find(write => write.path === '/subjects/DATE101' && write.method === 'PUT')
  expect(updated.body.semester_start_date).toBe('01/09/2026')
  expect(updated.body.semester_end_date).toBe('20/12/2026')
  expect(state.violations).toEqual([])
})

test('server: bấm điểm danh cuối trang mở bước trong viewport, quay lại giữ danh sách, retry giữ UUID', async ({ page }, info) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/attendance?course=WEB301')
  const row = page.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 20' })
  await row.getByRole('button', { name: 'Điểm danh', exact: true }).click()
  const heading = page.getByRole('heading', { name: 'Xác nhận điểm danh', exact: true }); await expect(heading).toBeFocused()
  const box = await heading.boundingBox(); expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y).toBeLessThan(260)
  await expect(page.getByRole('table', { name: 'Danh sách điểm danh' })).not.toBeVisible()
  await page.screenshot({ path: info.outputPath('attendance-step.png'), fullPage: true })
  await page.getByRole('button', { name: '← Danh sách lớp', exact: true }).click()
  await expect(row.getByRole('button', { name: 'Điểm danh', exact: true })).toBeFocused()
  await page.goForward(); await expect(heading).toBeFocused()
  await page.goBack(); await expect(row.getByRole('button', { name: 'Điểm danh', exact: true })).toBeFocused()
  await row.getByRole('button', { name: 'Điểm danh', exact: true }).click()
  state.failAttendance = true
  await page.getByRole('button', { name: 'Điểm danh thủ công', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).click()
  await expect(page.getByText('Server đang bận. Vui lòng thử lại.')).toBeVisible()
  await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đã ghi nhận điểm danh', exact: true })).toBeFocused()
  const writes = state.writes.filter(row => row.path === '/attendance'); expect(writes).toHaveLength(2); expect(writes[0].body).toEqual(writes[1].body)
  expect(writes[0].body).not.toHaveProperty('photo'); expect(writes[0].body).not.toHaveProperty('liveness')
  await page.getByRole('link', { name: 'Xem lịch sử', exact: true }).click(); await expect(page.getByRole('table', { name: 'Báo cáo server' })).toContainText('SV020')
})

test('server: server từ chối điểm danh (4xx) thì lần gửi sau là lượt mới, lấy giờ và UUID mới', async ({ page }) => {
  const state = await fixture(page); await login(page)
  await page.clock.install({ time: new Date('2026-12-21T16:29:20+07:00') })
  await page.goto('/#/app/attendance?course=WEB301')
  const row = page.getByRole('row').filter({ hasText: 'Sinh viên kiểm thử 20' })
  await row.getByRole('button', { name: 'Điểm danh', exact: true }).click()
  state.rejectAttendance = { code: 'VALIDATION_ERROR', message: 'Sinh viên chưa ghi danh vào môn này.' }
  await page.getByRole('button', { name: 'Điểm danh thủ công', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).click()
  await expect(page.getByText('Sinh viên chưa ghi danh vào môn này.')).toBeVisible()
  await page.clock.fastForward('11:00')
  await page.getByRole('button', { name: 'Xác nhận điểm danh', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đã ghi nhận điểm danh', exact: true })).toBeFocused()
  const [rejected, saved] = state.writes.filter(write => write.path === '/attendance').map(write => write.body)
  expect(saved.uuid).not.toBe(rejected.uuid)
  expect(saved.checkin_time).not.toBe(rejected.checkin_time)
  expect(state.violations).toEqual([])
})

test('server: CSV multipart, 202 vẫn chờ job, xem kết quả thật từ phản hồi', async ({ page }) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/students')
  state.finishJobs = false
  await page.getByRole('button', { name: 'Nhập CSV', exact: true }).click()
  await page.getByLabel('File CSV UTF-8').setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from('student_id,full_name\nSV101,Nguyen A\nSV102,Tran B') })
  await page.getByRole('button', { name: 'Gửi file để xử lý' }).click()
  await expect(page.getByRole('heading', { name: 'Đang chờ xử lý', exact: true })).toBeVisible()
  state.finishJobs = true
  await expect(page.getByText('2 đã nhập · 0 cập nhật · 0 bỏ qua', { exact: true })).toBeVisible()
  expect(state.writes.find(row => row.path === '/import/csv').body).toContain('name="type"')
})

test('server: trang Quản trị viên chặn file CSV sinh viên, cảnh báo tài khoản thiếu mật khẩu', async ({ page }, testInfo) => {
  const state = await fixture(page); await login(page); await page.goto('/#/app/admins')
  await page.getByRole('button', { name: 'Nhập CSV', exact: true }).click()
  const file = page.getByLabel('File CSV UTF-8'), send = page.getByRole('button', { name: 'Gửi file để xử lý' })
  await file.setInputFiles({ name: 'sinh-vien.csv', mimeType: 'text/csv', buffer: Buffer.from('student_id,full_name,email,phone,checkin_password,subject_id\nSV2001,Hoang Quoc Dat,sv005@example.com,0900000005,DiemDanh005,PRF192') })
  await expect(page.getByText(/Hãy nhập ở trang Sinh viên/)).toBeVisible()
  await expect(send).toBeDisabled()
  await page.screenshot({ path: testInfo.outputPath('admin-import-chan-file-sinh-vien.png') })
  await file.setInputFiles({ name: 'giang-vien.csv', mimeType: 'text/csv', buffer: Buffer.from('email,full_name,password\ngv1@truong.edu.vn,Nguyen Van Minh,Admin@123\ngv2@truong.edu.vn,Tran Thi Huong,') })
  await expect(page.getByText(/Hãy nhập ở trang/)).toHaveCount(0)
  await expect(page.getByText('1 tài khoản chưa có mật khẩu')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('admin-import-canh-bao-mat-khau.png') })
  await send.click()
  await expect(page.getByText(/đã nhập · /)).toBeVisible()
  expect(state.writes.find(row => row.path === '/import/csv').body).toContain('admin')
})

test('server: lịch sử mặc định mới nhất trước và vẫn cho đổi thứ tự', async ({ page }) => {
  await fixture(page)
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  const requests = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname.endsWith('/checkins')) requests.push(url.searchParams.get('sort'))
  })
  await page.goto('/#/app/reports?course=WEB301&tab=history')
  await expect(page.getByRole('heading', { name: 'Lịch sử & báo cáo', exact: true })).toBeVisible({ timeout: 20000 })
  await page.getByText('Lọc sinh viên và sắp xếp', { exact: true }).click()
  const sort = page.getByLabel('Sắp xếp lịch sử', { exact: true })
  await expect(sort).toHaveValue('-checkin_date')
  await expect.poll(() => requests).toContain('-checkin_date')
  await sort.selectOption('checkin_time')
  await expect.poll(() => requests.at(-1)).toBe('checkin_time')
})
test('server: báo cáo giữ khoảng ngày sang email, planned endpoint báo đúng lỗi', async ({ page }) => {
  const state = await fixture(page); state.checkins.push({ checkin_id: 1, student_id: 'SV001', subject_id: 'WEB301', checkin_date: '2026-11-14', checkin_time: '07:30:00' })
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  await page.goto('/#/app/reports?course=WEB301&date=2026-11-14')
  await page.getByRole('link', { name: 'Chuẩn bị email →' }).click()
  await expect(page.getByLabel('Từ ngày', { exact: true })).toHaveValue('2026-11-14'); await expect(page.getByLabel('Đến ngày', { exact: true })).toHaveValue('2026-11-14')
  state.jobResult = { smtp_status: 'simulated_no_smtp_config' }
  await page.getByRole('button', { name: 'Kiểm tra và gửi báo cáo' }).click(); await page.getByRole('button', { name: 'Gửi cho 1 người nhận' }).click()
  await expect(page.getByRole('heading', { name: 'Tác vụ email đã xử lý', exact: true })).toBeVisible()
  await expect(page.getByText('Chưa gửi được email', { exact: true })).toBeVisible()
  await expect(page.getByText('Máy chủ chưa cấu hình SMTP.', { exact: true })).toBeVisible()
  expect(state.writes.find(row => row.path.endsWith('/send-report')).body).toEqual({ date_from: '2026-11-14', date_to: '2026-11-14' })
  await page.route('**/api/v1/subjects/WEB301/attendance-summary*', route => route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Chức năng chưa triển khai trên server.' } } })); await page.goto('/#/app/reports?course=WEB301'); await page.getByRole('tab', { name: 'Tổng hợp học kỳ' }).click()
  await expect(page.getByText('Chức năng chưa triển khai trên server.', { exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Báo cáo server' })).toHaveCount(0)
})

test('server: job email chỉ báo gửi thành công khi SMTP xác nhận', async ({ page }) => {
  const state = await fixture(page); state.jobResult = { smtp_status: 'sent' }
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  await page.goto('/#/app/reports?course=WEB301&date=2026-11-14')
  await page.getByRole('link', { name: 'Chuẩn bị email →' }).click()
  await page.getByRole('button', { name: 'Kiểm tra và gửi báo cáo' }).click()
  await page.getByRole('button', { name: 'Gửi cho 1 người nhận' }).click()
  await expect(page.getByRole('heading', { name: 'Email đã gửi', exact: true })).toBeVisible()
  await expect(page.getByText('Email đã được gửi', { exact: true })).toBeVisible()
  expect(state.writes.find(row => row.path.endsWith('/send-report'))).toBeTruthy()
})

test('server: màn hình mobile/desktop không tràn, không lỗi runtime và ảnh kiểm tra UX', async ({ page }, info) => {
  await fixture(page); await login(page); const errors = []; page.on('pageerror', error => errors.push(error.message))
  for (const path of ['home', 'courses', 'courses/WEB301', 'students', 'students/SV001', 'attendance?course=WEB301', 'reports?course=WEB301', 'email?course=WEB301', 'admins', 'profile', 'settings']) {
    await page.goto(`/#/app/${path}`); await expect(page.locator('main h1')).toBeVisible(); await expect(page.getByText('Đang tải dữ liệu…', { exact: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if (['home', 'attendance?course=WEB301', 'email?course=WEB301'].includes(path)) await page.screenshot({ path: info.outputPath(`${path.split('?')[0]}-screen.png`), fullPage: true })
  }
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 }); await page.goto('/#/app/courses')
    await expect(page.getByRole('link', { name: 'Phát triển ứng dụng Web', exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`courses-${width}.png`), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('server: đăng nhập lỗi không dùng dữ liệu mẫu, ADMIN chỉ có thao tác đọc tài khoản', async ({ page }, info) => {
  const state = await fixture(page)
  await page.route('**/api/v1/auth/login', route => route.fulfill({ status: 401, json: { error: { code: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không chính xác.' } } }))
  await page.goto('/#/app/login'); await page.getByLabel('Email', { exact: false }).fill('sai@test.local'); await page.getByLabel('Mật khẩu', { exact: false }).fill('wrong')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await expect(page.getByText('Email hoặc mật khẩu không chính xác.', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Lịch dạy hôm nay' })).toHaveCount(0)
  await page.unroute('**/api/v1/auth/login')
  await page.route('**/api/v1/auth/login', route => route.fulfill({ json: { access_token: 'teacher', refresh_token: 'refresh', admin: { ...actor, role: 'ADMIN' } } }))
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Môn học phụ trách' })).toBeVisible()
  state.actor.role = 'ADMIN'
  await expect(page.getByRole('link', { name: /Quản trị viên|Tài khoản quản trị/ })).toHaveCount(0)
  await page.goto('/#/app/admins')
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thêm quản trị viên', exact: true })).toHaveCount(0)
  const menuButton = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
  if (await menuButton.isVisible()) await menuButton.click()
  await expect(page.getByRole('link', { name: 'Tài khoản quản trị', exact: true })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('admin-menu-role.png'), fullPage: true })
  expect(state.writes.some(row => row.path === '/auth/refresh')).toBe(false)
})

test('cấu hình demo mở màn đăng nhập mẫu và không xóa dữ liệu đã lưu', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('aegis.data-mode', 'demo')
  })
  await page.goto('/#/app/login')
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('aegis.data-mode'))).toBe('demo')
})
