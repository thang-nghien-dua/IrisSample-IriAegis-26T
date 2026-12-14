/* global localStorage, window, EventTarget, getComputedStyle */
import { test, expect } from '@playwright/test'
import { fixture, login as serverLogin } from './server-fixture.js'

test('trang đăng nhập server canh hai liên kết trên cùng hàng', async ({ page }, info) => {
  await fixture(page)
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 })
    await page.goto('/#/app/login')
    const demo = page.getByRole('button', { name: 'Mở dữ liệu mẫu', exact: true })
    const camera = page.getByRole('link', { name: 'Camera độc lập', exact: true })
    await expect(demo).toBeVisible()
    await expect(camera).toBeVisible()
    const demoBox = await demo.boundingBox()
    const cameraBox = await camera.boundingBox()
    expect(demoBox.height).toBeGreaterThanOrEqual(44)
    expect(cameraBox.height).toBe(demoBox.height)
    expect(cameraBox.y).toBeCloseTo(demoBox.y, 0)
    expect(cameraBox.x).toBeGreaterThanOrEqual(demoBox.x + demoBox.width)
    expect(cameraBox.x + cameraBox.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath(`login-server-${width}.png`), fullPage: true })
  }
})

async function preview(page) {
  await page.addInitScript(() => localStorage.setItem('aegis.data-mode', 'demo'))
  await page.goto('/#/app/login')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Hôm nay', exact: true })).toBeVisible()
}

test('MB-01 hiển thị đủ gợi ý tìm sinh viên cạnh bộ lọc', async ({ page }, info) => {
  await preview(page)
  await page.goto('/#/app/students')
  const search = page.getByPlaceholder('Tìm theo tên hoặc mã…')
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(search).toBeVisible()
    await expect.poll(() => search.evaluate(input => {
      const style = getComputedStyle(input)
      const canvas = input.ownerDocument.createElement('canvas').getContext('2d')
      canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
      return canvas.measureText(input.placeholder).width <=
        input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    }), `Gợi ý tìm kiếm bị cắt ở ${width}px`).toBe(true)
    await page.screenshot({ path: info.outputPath(`students-${width}.png`) })
  }
})

test('menu phân nhóm giữ đủ đường dẫn và trả focus khi đóng', async ({ page }, info) => {
  await preview(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const trigger = page.getByRole('button', { name: 'Mở menu điều hướng' })
  await trigger.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('navigation', { name: 'Điều hướng trên điện thoại' })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Sinh viên', exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Sao lưu', exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('iphone-menu.png') })
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('button', { name: 'Mở menu điều hướng' })).toBeVisible()
})

test('form trên iPhone giữ nút lưu trong vùng nhìn khi bàn phím thu nhỏ viewport', async ({ page }, info) => {
  await preview(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/app/students')
  await page.evaluate(() => {
    const viewport = new EventTarget()
    Object.assign(viewport, { height: 420, offsetTop: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  })
  await page.getByRole('button', { name: 'Thêm sinh viên', exact: true }).click()
  const save = page.getByRole('button', { name: 'Lưu sinh viên', exact: true })
  await expect(save).toBeVisible()
  const bounds = await save.boundingBox()
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(421)
  await page.screenshot({ path: info.outputPath('iphone-keyboard-viewport.png') })
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thêm sinh viên', exact: true })).toBeFocused()
})

test('chế độ API ghi đúng Server trên thanh ứng dụng', async ({ page }) => {
  await fixture(page); await serverLogin(page)
  await expect(page.getByRole('link', { name: 'Cấu hình kết nối server', exact: true })).toHaveText('Server')
  await expect(page.getByRole('link', { name: 'Thiết lập demo', exact: true })).toHaveCount(0)
})


test('drawer từ trái, accordion, backdrop và theme Android', async ({ page }, info) => {
  await page.setViewportSize({ width: 393, height: 680 })
  await preview(page)
  const trigger = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })
  expect(await page.locator('.portal-tabbar').count()).toBe(0)
  expect(await page.locator('.portal-appbar').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(102, 207, 207)')
  await trigger.click()
  const drawer = page.getByRole('dialog')
  const bounds = await drawer.boundingBox()
  await expect.poll(async () => Math.round((await drawer.boundingBox()).x)).toBe(0)
  expect(bounds.y).toBe(0)
  expect(bounds.width).toBeLessThan(340)
  expect(bounds.height).toBe(680)
  await expect(drawer.getByRole('link', { name: 'Điểm danh', exact: true })).toBeVisible()
  const management = drawer.locator('details').filter({ has: page.locator('summary', { hasText: 'Quản lý' }) })
  await management.locator('summary').click()
  await expect(management.getByRole('link', { name: 'Sinh viên', exact: true })).toBeHidden()
  await management.locator('summary').click()
  await expect(management.getByRole('link', { name: 'Sinh viên', exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('android-theme-left-drawer.png') })
  await page.mouse.click(380, 300)
  await expect(drawer).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await trigger.click()
  await drawer.getByRole('link', { name: 'Sinh viên', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sinh viên', exact: true })).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await trigger.click()
  await drawer.getByRole('button', { name: 'Đăng xuất', exact: true }).scrollIntoViewIfNeeded()
  const close = drawer.getByRole('button', { name: 'Đóng hộp thoại', exact: true })
  expect((await close.boundingBox()).y).toBeLessThan(90)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('báo cáo dùng số liệu gọn, sao lưu không có banner thừa', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-11-16T12:00:00+07:00'))
  await preview(page)
  await page.goto('/#/app/reports?course=WEB301')
  const summary = page.locator('dl[aria-label="Tổng quan điểm danh"]')
  await expect(summary).toBeVisible()
  await expect(summary.locator('dt')).toHaveText(['Đúng giờ', 'Muộn', 'Vắng'])
  await expect(summary.locator('dd')).toHaveText(['2', '1', '5'])
  await expect(page.locator('.portal-chart-track')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('report-plain-totals.png') })
  await page.goto('/#/app/backups')
  await expect(page.getByRole('heading', { name: 'Sao lưu & khôi phục', exact: true })).toBeVisible()
  await expect(page.getByText('Chỉ dùng dữ liệu thử nghiệm', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Mã hóa file khi tải xuống')).toBeVisible()
  await page.screenshot({ path: info.outputPath('backup-no-banner.png') })
})
