/* global window, document, URL */
// Issue #99: sinh viên đổi mật khẩu. Fixture giả lập server Nhóm 1; test này tự trả lời đăng nhập, /student/me và đổi mật khẩu.
import { test, expect } from '@playwright/test'
import { fixture } from './server-fixture.js'
import { requestErrors, responseErrors } from '../../scripts/openapi-contract.mjs'

const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

/** Server giả nhớ mật khẩu hiện tại và cờ mật khẩu tạm, giống POST /student/me/change-password của Nhóm 1. */
async function studentServer(page, { temporary = true } = {}) {
  const state = await fixture(page)
  const server = { password: 'TamThoi123', must: temporary, changes: [], forceError: null, violations: [] }
  const student = () => ({ account_id: 'ACC1', student_id: 'SV001', email: 'sv1@test.local', full_name: 'Sinh viên kiểm thử 01', role: 'STUDENT', must_change_password: server.must })
  state.student = student()
  await page.route(url => /\/api\/v1\/(auth\/login|student\/me(\/change-password)?)$/.test(url.pathname), async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1', ''), method = request.method()
    // Đường dẫn này không qua fixture chung, nên tự kiểm tra request/response theo openapi.yml.
    const reply = (json, status = 200) => {
      if (path !== '/auth/login') {
        const errors = [...requestErrors(method, path, { query: new URL(request.url()).searchParams, body: method === 'POST' ? request.postDataJSON() : undefined }), ...(status < 400 ? responseErrors(method, path, status, json) : [])]
        if (errors.length) server.violations.push(`${method} ${path}: ${errors.join('; ')}`)
      }
      return route.fulfill({ status, json })
    }
    if (path === '/auth/login') {
      const body = request.postDataJSON()
      if (body.password !== server.password) return route.fulfill({ status: 401, json: { error: { code: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không đúng.' } } })
      return route.fulfill({ json: { access_token: 'student-access', refresh_token: 'student-refresh', token_type: 'Bearer', expires_in: 3600, student: student() } })
    }
    if (path === '/student/me') return reply({ student: { student_id: 'SV001', full_name: 'Sinh viên kiểm thử 01', email: 'sv1@test.local', phone: null, class_name: null, login_email: 'sv1@test.local', iris_status: 'UNAVAILABLE', must_change_password: server.must } })
    const body = request.postDataJSON(); server.changes.push(body)
    if (server.forceError) return reply({ error: server.forceError }, server.forceError.status)
    if (Object.keys(body).sort().join() !== 'new_password,old_password') return reply({ error: { code: 'VALIDATION_ERROR', message: 'x' } }, 422)
    if (body.old_password !== server.password) return reply({ error: { code: 'INVALID_OLD_PASSWORD', message: 'Mật khẩu hiện tại không đúng.' } }, 400)
    if (body.old_password === body.new_password) return reply({ error: { code: 'SAME_PASSWORD', message: 'x' } }, 422)
    server.password = body.new_password; server.must = false
    return reply({ message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' })
  })
  return server
}
async function studentLogin(page, password) {
  await page.goto('/#/app/login')
  await page.getByLabel(/^Email/).fill('sv1@test.local'); await page.getByLabel(/^Mật khẩu/).fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}
async function fill(page, current, next, repeat = next) {
  await page.getByLabel('Mật khẩu hiện tại').fill(current)
  await page.getByLabel(/^Mật khẩu mới/).fill(next)
  await page.getByLabel('Nhập lại mật khẩu mới').fill(repeat)
  await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click()
}

test('sinh viên: mật khẩu tạm thì có lời nhắc, đổi xong về đăng nhập, chỉ mật khẩu mới vào được', async ({ page }, info) => {
  const server = await studentServer(page)
  await studentLogin(page, 'TamThoi123')
  await expect(page.getByRole('heading', { name: 'Điểm danh bằng mã QR' })).toBeVisible()
  const reminder = page.getByRole('status').filter({ hasText: 'Đổi mật khẩu ngay' })
  await expect(reminder).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('nhac-doi-mat-khau.png'), fullPage: true })
  await reminder.getByRole('link', { name: 'Đổi mật khẩu ngay' }).click()
  await expect(page).toHaveURL(/#\/app\/student\/password$/)
  await expect(page.getByRole('heading', { name: 'Đổi mật khẩu', level: 1 })).toBeVisible()
  await expect(page.getByText('Bạn đang dùng mật khẩu tạm')).toBeVisible()
  await expect(page.getByText('Đổi mật khẩu ngay')).toHaveCount(0)
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('trang-doi-mat-khau.png'), fullPage: true })

  await fill(page, 'TamThoi123', 'MatKhauMoi1')
  await expect(page).toHaveURL(/#\/app\/login$/)
  await expect(page.getByRole('status').filter({ hasText: 'Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.' })).toBeVisible()
  expect(server.changes.at(-1)).toEqual({ old_password: 'TamThoi123', new_password: 'MatKhauMoi1' })
  await page.screenshot({ path: info.outputPath('doi-xong-ve-dang-nhap.png'), fullPage: true })

  await studentLogin(page, 'TamThoi123')
  await expect(page.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible()
  await expect(page.getByText('Đã đổi mật khẩu.')).toHaveCount(0)
  await studentLogin(page, 'MatKhauMoi1')
  await expect(page.getByRole('heading', { name: 'Điểm danh bằng mã QR' })).toBeVisible()
  await expect(page.getByText('Đổi mật khẩu ngay')).toHaveCount(0)
  expect(server.violations).toEqual([])
})

test('sinh viên: sai mật khẩu hiện tại, trùng, quá ngắn hay không khớp đều báo rõ', async ({ page }, info) => {
  const server = await studentServer(page, { temporary: false })
  await studentLogin(page, 'TamThoi123')
  await expect(page.getByRole('heading', { name: 'Điểm danh bằng mã QR' })).toBeVisible()
  await expect(page.getByText('Đổi mật khẩu ngay')).toHaveCount(0)
  await page.goto('/#/app/student/password')
  await expect(page.getByText('Bạn đang dùng mật khẩu tạm')).toHaveCount(0)
  const alert = page.getByRole('alert')

  await fill(page, 'SaiMatKhau', 'MatKhauMoi1')
  await expect(alert).toHaveText('Mật khẩu hiện tại không đúng.')
  expect(await noOverflow(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('sai-mat-khau-hien-tai.png'), fullPage: true })
  await fill(page, 'TamThoi123', 'TamThoi123')
  await expect(alert).toHaveText('Mật khẩu mới phải khác mật khẩu hiện tại.')
  await fill(page, 'TamThoi123', '12345')
  await expect(alert).toHaveText('Mật khẩu mới phải có ít nhất 6 ký tự.')
  await fill(page, 'TamThoi123', 'MatKhauMoi1', 'MatKhauMoi2')
  await expect(alert).toHaveText('Hai ô mật khẩu mới chưa giống nhau.')
  expect(server.changes).toHaveLength(1) // Lỗi bắt được ở web thì không gửi lên server.

  server.forceError = { status: 422, code: 'SAME_PASSWORD', message: 'x' }
  await fill(page, 'TamThoi123', 'MatKhauMoi1')
  await expect(alert).toHaveText('Mật khẩu mới phải khác mật khẩu hiện tại.')
  server.forceError = { status: 422, code: 'VALIDATION_ERROR', message: 'x' }
  await fill(page, 'TamThoi123', 'MatKhauMoi1')
  await expect(alert).toHaveText('Mật khẩu mới phải từ 6 đến 128 ký tự, không có khoảng trắng ở đầu hoặc cuối.')
  await expect(page).toHaveURL(/#\/app\/student\/password$/)
  expect(server.violations).toEqual([])
})
