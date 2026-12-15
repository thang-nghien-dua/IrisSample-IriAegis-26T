/* global document, window, getComputedStyle, localStorage */
import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("aegis.data-mode", "demo");
    localStorage.setItem("aegis.camera-diagnostics", "true");
  });
});

async function login(page, teacher = false) {
  await page.goto("/#/app/login");
  if (teacher)
    await page
      .getByRole("button", { name: "Giảng viên Lan", exact: true })
      .click();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Lịch dạy hôm nay" }),
  ).toBeVisible();
}
test("đăng nhập, CRUD sinh viên, lưu sau reload, đăng xuất", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/students");
  await page
    .getByRole("button", { name: "Thêm sinh viên", exact: true })
    .click();
  await page.getByLabel("Mã sinh viên", { exact: false }).fill("SV999");
  await page.getByLabel("Họ tên", { exact: false }).fill("Sinh Viên Kiểm Thử");
  await page.getByRole("button", { name: "Lưu sinh viên" }).click();
  await expect(
    page.getByText("Sinh Viên Kiểm Thử", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Sinh Viên Kiểm Thử", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sửa SV999", exact: true }).click();
  await page.getByLabel("Họ tên", { exact: false }).fill("Sinh Viên Đã Sửa");
  await page.getByRole("button", { name: "Lưu sinh viên" }).click();
  await page.getByRole("button", { name: "Xóa SV999", exact: true }).click();
  await page.getByRole("button", { name: "Giữ lại" }).click();
  await expect(
    page.getByText("Sinh Viên Đã Sửa", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Xóa SV999", exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByText("Sinh Viên Đã Sửa", { exact: true })).toHaveCount(
    0,
  );
  if (
    !(await page
      .getByRole("button", { name: "Đăng xuất", exact: true })
      .isVisible())
  )
    await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
  await page
    .getByRole("button", { name: "Đăng xuất", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
});
test("giảng viên chỉ thấy môn của mình và không truy cập quản trị/backup", async ({
  page,
}) => {
  await login(page, true);
  await page.goto("/#/app/courses");
  await expect(
    page.getByText("Phát triển ứng dụng Web", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Cơ sở dữ liệu", { exact: true })).toHaveCount(0);
  await page.goto("/#/app/admins");
  await expect(
    page.getByText("Không có quyền truy cập", { exact: true }),
  ).toBeVisible();
  await page.goto("/#/app/backups");
  await expect(page.getByText("Không có quyền", { exact: true })).toBeVisible();
});
test("CSV xem trước lỗi, nhập hợp lệ và gán/bỏ sinh viên khỏi môn", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/students");
  await page.getByRole("button", { name: "Nhập CSV", exact: true }).click();
  const input = page.getByLabel("File CSV", { exact: false });
  await input.setInputFiles({
    name: "loi.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "id,name,email,className,password\nSV001,Trung,,K24,123456",
    ),
  });
  await expect(page.getByText("loi.csv", { exact: true })).toBeVisible();
  await expect(page.getByText("Mã đã tồn tại.", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nhập 1 bản ghi" }),
  ).toBeDisabled();
  await input.setInputFiles({
    name: "tot.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "id,name,email,className,password\nSV099,SV Import,,K24,123456",
    ),
  });
  await expect(page.getByText("tot.csv", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nhập 1 bản ghi" }).click();
  await expect(page.getByText("SV Import", { exact: true })).toBeVisible();
  await page.goto("/#/app/courses/WEB301");
  await page.getByRole("button", { name: "Gán sinh viên có sẵn" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Sinh viên", { exact: true })
    .selectOption("SV099");
  await page.getByRole("button", { name: "Gán vào môn", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "SV Import" });
  await row.getByRole("button", { name: "Bỏ khỏi môn" }).click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByText("SV Import", { exact: true })).toHaveCount(0);
  await page.goto("/#/app/students/SV099");
  await expect(page.getByRole("heading", { name: "SV Import" })).toBeVisible();
});
test("điểm danh giả lập: sai mật khẩu, liveness thất bại, thử lại và không ghi trùng", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/attendance?course=WEB301");
  const row = page.getByRole("row").filter({ hasText: "Phạm Quốc Huy" });
  await row.getByRole("button", { name: "Điểm danh", exact: true }).click();
  await page.getByLabel("Mật khẩu điểm danh", { exact: false }).fill("sai");
  await page.getByRole("button", { name: "Tiếp tục đến camera" }).click();
  await expect(
    page.getByText("Mật khẩu điểm danh demo chưa đúng."),
  ).toBeVisible();
  await page.getByLabel("Mật khẩu điểm danh", { exact: false }).fill("123456");
  await page.getByRole("button", { name: "Tiếp tục đến camera" }).click();
  await page.getByText("Kiểm thử giao diện", { exact: true }).click();
  await page
    .getByRole("button", { name: "Dùng kịch bản không camera (giả lập)" })
    .click();
  await page.getByLabel("Kịch bản liveness / đối sánh").selectOption("fail");
  await page.getByRole("button", { name: "Chạy kiểm tra giả lập" }).click();
  await expect(
    page.getByText("Giả lập: không đạt liveness.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Kịch bản liveness / đối sánh").selectOption("pass");
  await page.getByRole("button", { name: "Chạy kiểm tra giả lập" }).click();
  await page.getByRole("button", { name: "Xác nhận kết quả demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Đã ghi nhận điểm danh demo" }),
  ).toBeVisible();
  await page.goto("/#/app/attendance?course=WEB301");
  await page.reload();
  await expect(
    page.getByRole("row").filter({ hasText: "Phạm Quốc Huy" }),
  ).toContainText("Đã ghi nhận");
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Phạm Quốc Huy" })
      .getByRole("button", { name: "Điểm danh", exact: true }),
  ).toHaveCount(0);
  await page.goto("/#/app/reports?course=WEB301");
  await expect(
    page.getByRole("row").filter({ hasText: "Phạm Quốc Huy" }),
  ).toContainText(/Đúng giờ|Muộn/);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất CSV đang lọc" }).click();
  expect((await downloading).suggestedFilename()).toContain("bao-cao-WEB301");
});
test("email lỗi rồi thử lại; backup sai mật khẩu và khôi phục", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/settings");
  await page.getByLabel("Kịch bản phản hồi").selectOption("error");
  await page.goto("/#/app/email?course=WEB301");
  await expect(
    page.getByRole("button", { name: "Xem trước email" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Xuất CSV đính kèm" }).click();
  await page.getByRole("button", { name: "Xem trước email" }).click();
  await page.getByRole("button", { name: "Gửi giả lập", exact: true }).click();
  await expect(
    page.getByText("Giả lập lỗi kết nối.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.goto("/#/app/settings");
  await page.getByLabel("Kịch bản phản hồi").selectOption("success");
  await page.goto("/#/app/email?course=WEB301");
  await expect(
    page.getByRole("button", { name: "Xem trước email" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Xuất CSV đính kèm" }).click();
  await page.getByRole("button", { name: "Xem trước email" }).click();
  await page.getByRole("button", { name: "Gửi giả lập", exact: true }).click();
  await expect(
    page.getByText("Đã ghi nhận gửi giả lập", { exact: true }),
  ).toBeVisible();
  await page.goto("/#/app/backups");
  await page
    .getByRole("button", { name: "Tạo bản sao lưu", exact: true })
    .click();
  await page.getByLabel("Mật khẩu tài khoản demo", { exact: true }).fill("sai");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByText("Mật khẩu demo chưa đúng.")).toBeVisible();
  await page
    .getByLabel("Mật khẩu tài khoản demo", { exact: true })
    .fill("Demo@123");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await page.getByRole("button", { name: "Khôi phục", exact: true }).click();
  await page
    .getByLabel("Mật khẩu tài khoản demo", { exact: true })
    .fill("Demo@123");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
});
test("khởi tạo lần đầu và quên/đặt lại mật khẩu demo", async ({ page }) => {
  await login(page);
  await page.goto("/#/app/settings");
  await page.getByRole("button", { name: "Thử khởi tạo lần đầu" }).click();
  await page
    .getByLabel("Mật khẩu tài khoản demo", { exact: true })
    .fill("Demo@123");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await page
    .getByLabel("Họ tên Super Admin", { exact: false })
    .fill("Quản Trị Mới");
  await page.getByLabel("Email", { exact: false }).fill("moi@demo.test");
  await page.getByLabel("Nhập lại mật khẩu", { exact: false }).fill("Demo@123");
  await page
    .getByRole("button", { name: "Tạo Super Admin", exact: true })
    .click();
  await page.getByRole("button", { name: "Quên mật khẩu?" }).click();
  await page.getByRole("button", { name: "Tạo yêu cầu demo" }).click();
  await page.getByRole("button", { name: "Mở đặt lại mật khẩu" }).click();
  await page.getByLabel("Mật khẩu mới", { exact: false }).fill("Demo@456");
  await page.getByLabel("Nhập lại mật khẩu", { exact: false }).fill("Demo@456");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Lịch dạy hôm nay" }),
  ).toBeVisible();
});
test("quay lại danh sách rồi đổi môn không dùng kết quả xác thực cũ", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/settings");
  await page.getByLabel("Kịch bản phản hồi").selectOption("slow");
  await page.goto("/#/app/attendance?course=WEB301");
  await page
    .getByRole("row")
    .filter({ hasText: "Phạm Quốc Huy" })
    .getByRole("button", { name: "Điểm danh", exact: true })
    .click();
  await page.getByLabel("Mật khẩu điểm danh", { exact: false }).fill("123456");
  await page.getByRole("button", { name: "Tiếp tục đến camera" }).click();
  await page
    .getByRole("button", { name: "← Danh sách lớp", exact: true })
    .click();
  await page.getByRole("button", { name: "Đổi buổi học" }).click();
  await page.getByLabel("Môn học", { exact: true }).selectOption("CSDL201");
  await page.getByRole("button", { name: "Xem danh sách lớp" }).click();
  // Allow the old simulated response to return; no face flow should open for the new class.
  await page.waitForTimeout(2100);
  await expect(
    page.getByRole("button", { name: "Dùng kịch bản không camera (giả lập)" }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Phạm Quốc Huy" })
      .getByRole("button", { name: "Điểm danh", exact: true }),
  ).toBeEnabled();
});

test("tất cả trang nghiệp vụ không lỗi runtime/tràn ngang", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  for (const path of [
    "home",
    "courses",
    "courses/WEB301",
    "students",
    "students/SV001",
    "admins",
    "profile",
    "attendance",
    "reports",
    "email",
    "backups",
    "settings",
  ]) {
    await page.goto("/#/app/" + path);
    await expect(page.locator(".ui-main h1")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      path,
    ).toBe(true);
    if (["home", "courses", "attendance", "profile"].includes(path))
      await page.screenshot({
        path: testInfo.outputPath(`portal-${path}.png`),
        fullPage: true,
      });
  }
  expect(errors).toEqual([]);
});

test("bố cục mobile: nội dung đầu trang, menu và form", async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto("/#/app/login");
  await expect(
    page.getByRole("button", { name: "Đăng nhập", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("login.png"),
    fullPage: true,
  });
  await login(page);
  const title = await page
    .getByRole("heading", { name: "Hôm nay", exact: true })
    .boundingBox();
  expect(title.y).toBeLessThan(isMobile ? 130 : 160);
  if (isMobile) {
    await expect(page.locator(".portal-rail")).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Mở menu điều hướng" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("menu-mobile.png"),
      fullPage: true,
    });
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "Sinh viên", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } else await page.goto("/#/app/students");
  await page
    .getByRole("button", { name: "Thêm sinh viên", exact: true })
    .click();
  await page.screenshot({
    path: testInfo.outputPath("form-student.png"),
    fullPage: true,
  });
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Lưu sinh viên" }),
  ).toBeVisible();
  expect(
    await dialog
      .getByLabel("Họ tên", { exact: false })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await page.keyboard.press("Escape");
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#/app/attendance");
    await expect(
      page.getByRole("heading", { name: "Điểm danh", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`attendance-${width}.png`),
      fullPage: true,
    });
  }
});

test("hồ sơ có trường Android; lọc điểm danh và mở thống kê sinh viên", async ({
  page,
}, testInfo) => {
  await login(page);
  await page.goto("/#/app/profile");
  await page.getByRole("button", { name: "Chỉnh sửa hồ sơ" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Số điện thoại").fill("0901234567");
  await dialog.getByLabel("Ngày sinh").fill("2000-02-20");
  await dialog.getByLabel("Giới tính").selectOption("Nam");
  await dialog.getByLabel("Mô tả").fill("Giảng viên thử nghiệm");
  await dialog.getByLabel("Mô tả").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("profile-form.png") });
  await dialog.getByRole("button", { name: "Lưu quản trị viên" }).click();
  await page.reload();
  await expect(page.getByText("0901234567", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Giảng viên thử nghiệm", { exact: true }),
  ).toBeVisible();
  await page.goto("/#/app/courses/WEB301");
  await page.getByLabel("Lọc điểm danh hôm nay").selectOption("done");
  await expect(
    page.getByRole("row").filter({ hasText: "Phạm Quốc Huy" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("row").filter({ hasText: "Nguyễn An Bình" }),
  ).toBeVisible();
  await page.goto("/#/app/reports?course=WEB301");
  await page.getByRole("tab", { name: "Tổng hợp học kỳ" }).click();
  await page
    .getByRole("button", { name: "Thống kê Phạm Quốc Huy", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "1 ngày học có ghi nhận",
  );
  await page.screenshot({ path: testInfo.outputPath("student-stats.png") });
});

test("email bỏ chọn người nhận thì không gửi được dù đã xuất CSV", async ({
  page,
}) => {
  await login(page);
  await page.goto("/#/app/email?course=WEB301");
  await page.getByRole("button", { name: "Xuất CSV đính kèm" }).click();
  await expect(
    page.getByRole("button", { name: "Xem trước email" }),
  ).toBeEnabled();
  await page
    .getByRole("checkbox", { name: "Chọn tất cả người nhận" })
    .uncheck();
  await expect(
    page.getByRole("button", { name: "Xem trước email" }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Chọn daotao@demo.test", exact: true })
    .check();
  await page.getByRole("button", { name: "Xem trước email" }).click();
  await expect(page.getByRole("dialog")).toContainText("daotao@demo.test");
});
