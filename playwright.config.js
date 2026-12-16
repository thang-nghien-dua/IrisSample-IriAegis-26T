import { defineConfig, devices } from '@playwright/test'

const deviceFlowTestMatch = [
  '**/portal.spec.js',
  '**/issue-9-account-course-enrollment.spec.js',
  '**/attendance-workspace.spec.js',
  '**/mobile-layout.spec.js',
]
const deviceFlowGrep = /(?:đăng nhập, CRUD sinh viên, lưu sau reload, đăng xuất|điểm danh giả lập: sai mật khẩu, liveness thất bại, thử lại và không ghi trùng|Issue #9 - tạo, sửa, xem danh sách và xóa môn học|Issue #9 - ghi danh và bỏ sinh viên khỏi môn học|server attendance offers face verification and one-tap manual fallback|báo cáo dùng số liệu gọn, sao lưu không có banner thừa|menu phân nhóm giữ đủ đường dẫn và trả focus khi đóng)/

function emulatedDeviceProject(name, device, browserName) {
  return {
    name,
    testMatch: deviceFlowTestMatch,
    grep: deviceFlowGrep,
    use: { ...devices[device], browserName },
  }
}

export default defineConfig({
  testDir: './tests/ui',
  testIgnore: '**/server-contract.spec.js',
  fullyParallel: true,
  workers: 2,
  timeout: 30000,
  use: { timezoneId: 'Asia/Ho_Chi_Minh', baseURL: 'http://127.0.0.1:5187', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-chrome', use: { channel: 'chrome', viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile-chrome', use: { channel: 'chrome', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    emulatedDeviceProject('iPhone SE', 'iPhone SE', 'webkit'),
    emulatedDeviceProject('iPhone 12', 'iPhone 12', 'webkit'),
    emulatedDeviceProject('iPhone 14', 'iPhone 14', 'webkit'),
    emulatedDeviceProject('iPhone 15 Pro Max', 'iPhone 15 Pro Max', 'webkit'),
    emulatedDeviceProject('iPad (gen 7)', 'iPad (gen 7)', 'webkit'),
    emulatedDeviceProject('Pixel 7', 'Pixel 7', 'chromium'),
    emulatedDeviceProject('Galaxy S9+', 'Galaxy S9+', 'chromium'),
    {
      name: 'laptop-1366x768',
      testMatch: deviceFlowTestMatch,
      grep: deviceFlowGrep,
      use: { browserName: 'chromium', viewport: { width: 1366, height: 768 } },
    },
    {
      name: 'desktop-1920x1080',
      testMatch: deviceFlowTestMatch,
      grep: deviceFlowGrep,
      use: { browserName: 'chromium', viewport: { width: 1920, height: 1080 } },
    },
  ],
  // VITE_STREAM_SECURITY_TEST: trình duyệt tự động luôn có navigator.webdriver và camera giả; test tự bật lại kiểm tra camera ảo khi cần.
  webServer: { command: 'npm run dev -- --port 5187 --strictPort', url: 'http://127.0.0.1:5187', reuseExistingServer: false, env: { VITE_STREAM_SECURITY_TEST: '1' } },
})
