/* global localStorage, window, document, sessionStorage */
import { test, expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { URL } from 'node:url'

import { fixture, login, pickSubject, png, resumeSession } from './server-fixture.js'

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
  // Server Nhóm 1 bỏ qua ô chữ trong multipart, nên ảnh và thông tin đi hai request.
  const [upload, info2] = state.writes.filter(write => write.path === '/students/SV001' && write.method === 'PUT')
  expect(upload.body).toContain('name="photo"')
  expect(upload.body).not.toContain('name="photo_path"')
  expect(info2.body.full_name).toBe('Minh Anh')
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
  const state = await fixture(page); state.actor.role = 'ADMIN'; await resumeSession(page)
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
  await pickSubject(page, 'Môn ghi danh', 'WEB301')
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
  await page.goto('/#/app/login'); await page.getByLabel('Email', { exact: false }).fill('sai@test.local'); await page.getByLabel(/^Mật khẩu/).fill('wrong')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await expect(page.getByText('Email hoặc mật khẩu không chính xác.', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Lịch dạy hôm nay' })).toHaveCount(0)
  await page.unroute('**/api/v1/auth/login')
  state.actor.role = 'ADMIN'; await resumeSession(page)
  await expect(page.getByRole('link', { name: /Tài khoản & phân quyền/ })).toHaveCount(0)
  await page.goto('/#/app/admins')
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thêm tài khoản', exact: true })).toHaveCount(0)
  const menuButton = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
  if (await menuButton.isVisible()) await menuButton.click()
  await expect(page.getByRole('link', { name: 'Tài khoản & phân quyền', exact: true })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('admin-menu-role.png'), fullPage: true })
  expect(state.writes.some(row => row.path === '/auth/refresh')).toBe(false)
})

test('trình duyệt còn lưu chế độ dữ liệu mẫu cũ vẫn mở đăng nhập Server', async ({ page }) => {
  await fixture(page)
  await page.addInitScript(() => localStorage.setItem('aegis.data-mode', 'demo'))
  await login(page)
  await expect(page.getByRole('link', { name: 'Kết nối server: Đã kết nối', exact: true })).toBeVisible()
  await page.goto('/#/app/settings')
  await expect(page.getByRole('heading', { name: 'Tra cứu tác vụ' })).toBeVisible()
  await expect(page.getByText(/dữ liệu mẫu/i)).toHaveCount(0)
})

test('server: ảnh trùng khuôn mặt báo ở phần ảnh, giữ form và không đổi thông tin', async ({ page }, info) => {
  const state = await fixture(page); await login(page)
  const puts = []
  await page.route('**/students/SV001', route => {
    if (route.request().method() !== 'PUT') return route.fallback()
    puts.push(route.request().headers()['content-type'])
    return route.fulfill({ status: 409, json: { error: { code: 'FACE_ALREADY_REGISTERED', message: 'Khuôn mặt đã đăng ký.', details: { student_id: 'SV002' } } } })
  })
  await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Sửa SV001', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cập nhật thông tin' })
  await dialog.getByLabel('Họ tên').fill('Tên Mới')
  await dialog.getByLabel('Hoặc chọn ảnh JPEG / PNG', { exact: true }).setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: png })
  await dialog.getByRole('button', { name: 'Lưu thay đổi' }).click()
  const message = dialog.locator('.server-student-photo-field').getByText('Khuôn mặt này đã đăng ký cho sinh viên SV002, hãy chụp ảnh của chính sinh viên.')
  await expect(message).toBeInViewport()
  await expect(dialog.getByLabel('Họ tên')).toHaveValue('Tên Mới')
  expect(puts).toHaveLength(1)
  expect(puts[0]).toContain('multipart/form-data')
  expect(state.students.find(row => row.student_id === 'SV001').full_name).not.toBe('Tên Mới')
  await page.screenshot({ path: info.outputPath('student-duplicate-face.png'), animations: 'disabled' })
})

test('server: CSV toàn dòng sai hiện từng lỗi và không báo như thành công', async ({ page }, info) => {
  await fixture(page); await login(page)
  await page.route('**/jobs/*', route => route.fulfill({ json: { job_id: 'job-bad', status: 'finished', result: { imported: 0, updated: 0, skipped: 2, errors: ['Dòng 2: Lỗi A.', 'Dòng 3: Lỗi B.'] } } }))
  await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Nhập CSV', exact: true }).click()
  const file = page.getByLabel('File CSV UTF-8')
  await file.setInputFiles({ name: 'cu.csv', mimeType: 'text/csv', buffer: Buffer.from('student_id,full_name,photo_path\nSV101,Nguyen A,') })
  await expect(page.getByText('Hãy xóa cột photo_path', { exact: false })).toBeVisible()
  await file.setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from('student_id,full_name,sdt\nSV101,Nguyen A,1') })
  await expect(page.getByText('Có cột sẽ bị bỏ qua')).toBeVisible()
  await page.getByRole('button', { name: 'Gửi file để xử lý' }).click()
  await expect(page.getByText('Không nhập được dòng nào')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Dòng 3: Lỗi B.' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('csv-all-bad.png'), animations: 'disabled' })
})

test('server: thêm mới bị trùng khuôn mặt thì giữ form, đổi ảnh rồi lưu lại được', async ({ page }) => {
  await fixture(page); await login(page)
  let duplicate = true
  await page.route('**/students', route => {
    if (route.request().method() !== 'POST' || !duplicate) return route.fallback()
    duplicate = false
    return route.fulfill({ status: 409, json: { error: { code: 'FACE_ALREADY_REGISTERED', message: 'Khuôn mặt đã đăng ký.', details: { student_id: 'SV001' } } } })
  })
  await page.goto('/#/app/students')
  await page.getByRole('button', { name: 'Thêm sinh viên', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Mã sinh viên').fill('SV997')
  await dialog.getByLabel('Họ tên').fill('Nguyễn Văn Thử')
  const file = dialog.getByLabel('Hoặc chọn ảnh JPEG / PNG', { exact: true })
  await file.setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: png })
  await dialog.getByRole('button', { name: 'Lưu sinh viên' }).click()
  const message = dialog.locator('.server-student-photo-field').getByText('Khuôn mặt này đã đăng ký cho sinh viên SV001', { exact: false })
  await expect(message).toBeVisible()
  await expect(dialog.getByLabel('Mã sinh viên')).toHaveValue('SV997')
  await expect(dialog.getByLabel('Họ tên')).toHaveValue('Nguyễn Văn Thử')
  await file.setInputFiles({ name: 'other.png', mimeType: 'image/png', buffer: png })
  await expect(message).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Lưu sinh viên' }).click()
  await expect(dialog).toHaveCount(0)
})

test('server: báo cáo theo ngày hiện cả lớp và xuất trạng thái', async ({ page }, info) => {
  const state = await fixture(page)
  state.memberships.set('WEB301', new Set(['SV001', 'SV002']))
  state.checkins.push({ checkin_id: 1, student_id: 'SV001', subject_id: 'WEB301', checkin_date: '2026-11-14', checkin_time: '07:30:00' })
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  await page.goto('/#/app/reports?course=WEB301&date=2026-11-14')
  const table = page.getByRole('table', { name: 'Báo cáo server' })
  await expect(table.getByRole('row').filter({ hasText: 'SV001' })).toContainText('Có mặt')
  await expect(table.getByRole('row').filter({ hasText: 'SV001' })).toContainText('07:30:00')
  await expect(table.getByRole('row').filter({ hasText: 'SV002' })).toContainText('Chưa điểm danh')
  await expect(page.getByLabel('Tổng quan theo ngày')).toContainText('2')
  await page.screenshot({ path: info.outputPath('bao-cao-theo-ngay.png'), fullPage: false })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất toàn bộ CSV' }).click()
  expect((await download).suggestedFilename()).toContain('day-toan-bo.csv')
})

test('server: báo cáo tự cập nhật lượt và dừng khi rời tab', async ({ page }) => {
  const state = await fixture(page)
  state.memberships.set('WEB301', new Set(['SV001', 'SV002']))
  state.checkins.push({ checkin_id: 1, student_id: 'SV001', subject_id: 'WEB301', checkin_date: '2026-11-14', checkin_time: '07:30:00' })
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  await page.clock.install()
  let requests = 0
  page.on('request', request => {
    if (request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/api/v1/attendance')) requests++
  })
  await page.goto('/#/app/reports?course=WEB301&date=2026-11-14')
  const table = page.getByRole('table', { name: 'Báo cáo server' })
  const second = table.getByRole('row').filter({ hasText: 'SV002' })
  await expect(second).toContainText('Chưa điểm danh', { timeout: 15000 })
  state.checkins.push({ checkin_id: 2, student_id: 'SV002', subject_id: 'WEB301', checkin_date: '2026-11-14', checkin_time: '08:10:00' })
  await page.clock.fastForward(5500)
  await expect(second).toContainText('Có mặt', { timeout: 15000 })
  await expect(second).toContainText('08:10:00')
  await page.getByRole('tab', { name: 'Lịch sử' }).click()
  await expect(page.getByRole('tab', { name: 'Lịch sử' })).toHaveAttribute('aria-selected', 'true')
  const before = requests
  await page.clock.fastForward(11000)
  expect(requests).toBe(before)
})

test('server: tài khoản sinh viên có khung riêng, không vào được màn quản lý', async ({ page }, info) => {
  const state = await fixture(page)
  state.student = { student_id: 'SV001', full_name: 'Sinh viên kiểm thử 01', email: 'sv1@test.local', role: 'STUDENT' }
  await page.goto('/#/app/login')
  await page.getByLabel('Email', { exact: false }).fill('sv1@test.local'); await page.getByLabel(/^Mật khẩu/).fill('matkhau')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  const heading = page.getByRole('heading', { name: 'Điểm danh bằng mã QR' })
  await expect(heading).toBeVisible()
  for (const route of ['students', 'admins', 'backups', 'home', 'student/khong-co']) {
    await page.evaluate(value => { window.location.hash = `/app/${value}` }, route)
    await expect(heading).toBeVisible()
  }
  const mobile = page.viewportSize().width < 768, menu = page.getByRole('button', { name: 'Mở menu điều hướng' })
  const nav = page.getByRole('navigation', { name: mobile ? 'Điều hướng trên điện thoại' : 'Điều hướng chính' })
  await page.screenshot({ path: info.outputPath('sinh-vien-trang-chinh.png') })
  const pages = { 'Lịch sử điểm danh': 'history', 'Môn đang học': 'courses', 'Thông tin cá nhân': 'profile', 'Khuôn mặt của tôi': 'face', 'Đổi mật khẩu': 'password' }
  for (const [label, path] of Object.entries(pages)) {
    if (mobile) await menu.click()
    await expect(nav.getByRole('link')).toHaveText(['Điểm danh QR', ...Object.keys(pages)])
    if (path === 'history') await page.screenshot({ path: info.outputPath('sinh-vien-menu.png'), animations: 'disabled' })
    await nav.getByRole('link', { name: label }).click()
    await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
    expect(page.url()).toMatch(new RegExp(`#/app/student/${path}$`))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  await page.screenshot({ path: info.outputPath('sinh-vien-trang-trong.png') })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Đổi mật khẩu' })).toBeVisible()
  if (mobile) await menu.click()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await page.getByRole('dialog', { name: 'Đăng xuất?' }).getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
  expect(await page.evaluate(() => [window.localStorage.getItem('aegis.student-session'), window.sessionStorage.getItem('aegis.server-session')])).toEqual([null, null])
})

test('server: giảng viên mở đường dẫn của sinh viên thì được báo rõ', async ({ page }) => {
  await fixture(page); await login(page)
  await page.goto('/#/app/student/history')
  await expect(page.getByRole('heading', { name: 'Trang dành cho sinh viên' })).toBeVisible()
})

test('server: báo cáo theo ngày và CSV vẫn giữ lượt của sinh viên đã hủy ghi danh', async ({ page }, info) => {
  const state = await fixture(page)
  state.memberships.set('WEB301', new Set(['SV001']))
  state.checkins.push({ checkin_id: 1, student_id: 'SV003', subject_id: 'WEB301', checkin_date: '2026-11-14', checkin_time: '07:35:00' })
  await page.addInitScript(() => sessionStorage.setItem('aegis.server-session', JSON.stringify({ access_token: 'access-test', refresh_token: 'refresh-test' })))
  await page.goto('/#/app/reports?course=WEB301&date=2026-11-14')
  const table = page.getByRole('table', { name: 'Báo cáo server' })
  const removed = table.getByRole('row').filter({ hasText: 'SV003' })
  await expect(removed).toContainText('Có mặt (ngoài danh sách lớp)')
  await expect(removed).toContainText('07:35:00')
  await expect(table.getByRole('row').filter({ hasText: 'SV001' })).toContainText('Chưa điểm danh')
  await page.screenshot({ path: info.outputPath('bao-cao-ngoai-danh-sach.png'), fullPage: true })
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất toàn bộ CSV' }).click()
  const chunks = []
  for await (const chunk of await (await downloading).createReadStream()) chunks.push(chunk)
  const csv = Buffer.concat(chunks).toString('utf8')
  expect(csv).toContain('SV003')
  expect(csv).toContain('Có mặt (ngoài danh sách lớp)')
})
