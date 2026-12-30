/* global window, EventTarget, getComputedStyle */
import { test, expect } from '@playwright/test'
import { fixture, login as serverLogin } from './server-fixture.js'

test('trang đăng nhập chỉ có chế độ Server, không còn lối vào dữ liệu mẫu', async ({ page }, info) => {
  await fixture(page)
  for (const width of [390, 360, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 })
    await page.goto('/#/app/login')
    const camera = page.getByRole('link', { name: 'Camera độc lập', exact: true })
    await expect(camera).toBeVisible()
    await expect(page.getByText(/dữ liệu mẫu/i)).toHaveCount(0)
    const cameraBox = await camera.boundingBox()
    expect(cameraBox.height).toBeGreaterThanOrEqual(44)
    expect(cameraBox.x + cameraBox.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath(`login-server-${width}.png`), fullPage: true })
  }
})

async function preview(page) { await fixture(page); await serverLogin(page) }

test('MB-01 hiển thị đủ gợi ý trong ô tìm cạnh nút Tìm kiếm', async ({ page }, info) => {
  await preview(page)
  for (const route of ['students', 'courses', 'admins', 'attendance?course=WEB301']) {
    await page.goto(`/#/app/${route}`)
    const search = page.locator('.server-search').getByRole('searchbox')
    for (const width of [390, 360, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await expect(search).toBeVisible()
      await expect.poll(() => search.evaluate(input => {
        const style = getComputedStyle(input)
        const canvas = input.ownerDocument.createElement('canvas').getContext('2d')
        canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
        return canvas.measureText(input.placeholder).width <=
          input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      }), `Gợi ý tìm kiếm ở ${route} bị cắt tại ${width}px`).toBe(true)
      await page.screenshot({ path: info.outputPath(`${route.split('?')[0]}-${width}.png`) })
    }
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
  await expect(dialog.getByRole('link', { name: 'Tài khoản & phân quyền', exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Gửi báo cáo', exact: true })).toBeVisible()
  await expect(dialog.locator('summary')).toHaveText(['Lớp học', 'Quản lý', 'Tài khoản'])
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
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('thanh ứng dụng ghi trạng thái kết nối server', async ({ page }) => {
  await fixture(page); await serverLogin(page)
  await expect(page.getByRole('link', { name: 'Kết nối server: Đã kết nối', exact: true })).toBeVisible()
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

for (const width of [390, 360, 768, 1440]) {
  test.describe('#56 giao diện ' + width + 'px', () => {
    // Khởi tạo viewport trước khi tải trang để WebKit vẽ đúng vùng tương tác.
    test.use({ viewport: { width, height: width === 360 ? 640 : 844 } })

    test('danh sách và hộp thoại quản lý', async ({ page }, info) => {
      test.slow()
      const state = await fixture(page)
      state.backups.push({ backup_id: 'bkp_20261222_131500_ab12cd', created_at: '2026-12-22T13:15:00Z',
        created_by: 'ADM1', note: 'Sao lưu trước kỳ thi cuối học kỳ', size_bytes: 20480, counts: {} })
      await serverLogin(page)
      for (const [route, action] of [
        ['admins', 'Sửa ADM1'],
        ['backups', 'Tạo bản sao lưu'],
        ['courses', 'Thêm môn học'],
        ['students', 'Thêm sinh viên'],
      ]) {
        await page.goto('/#/app/' + route)
        const open = page.getByRole('button', { name: action, exact: true })
        await expect(open).toBeVisible()
        for (const modal of [false, true]) {
          if (modal) await open.click()
          const scope = page.locator(modal ? 'dialog[open]' : 'body')
          await expect(scope).toBeVisible()
          await scope.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
          const label = route + (modal ? '-form-' : '-') + width
          await page.screenshot({ path: info.outputPath(label + '.png'), scale: 'css', animations: 'disabled' })
          const clipped = await scope.evaluate(root => {
            const controls = [root, ...root.querySelectorAll('button, label:not(.ui-sr-only), h1, h2, h3')]
            return controls.filter(el => {
              const rect = el.getBoundingClientRect()
              return rect.width && (rect.left < -1 || rect.right > window.innerWidth + 1 ||
                el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
            }).map(el => el.tagName + ' ' + el.className + ' ' + el.textContent.slice(0, 40))
          })
          expect.soft(clipped, label).toEqual([])
          if (modal) {
            if (width < 768) {
              const box = await scope.boundingBox()
              expect.soft(box.width, label).toBeCloseTo(width, 0)
            }
            const body = scope.locator('.ui-dialog-body')
            await body.evaluate(el => { el.scrollTop = el.scrollHeight })
            const submit = scope.locator('.ui-dialog-footer button').last()
            const bounds = await submit.boundingBox()
            expect(bounds.y, label).toBeGreaterThanOrEqual(0)
            expect(bounds.y + bounds.height, label).toBeLessThanOrEqual(page.viewportSize().height + 1)
            await expect.poll(() => submit.evaluate(el => {
              const rect = el.getBoundingClientRect()
              return el.contains(el.ownerDocument.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
            }), label).toBe(true)
            await page.keyboard.press('Escape')
            await expect(scope).toHaveCount(0)
          }
        }
      }
    })
  })
}
