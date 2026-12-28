import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTimeSlot,
  parseSemesterDate,
  photoErrorMessage,
  validateEntity,
  validateImportRows,
} from "./server/validation.js";

test("họ tên chỉ nhận chữ cái (BUG-SRV-003)", () => {
  assert.deepEqual(
    validateEntity("students", { full_name: "Nguyễn Văn An" }),
    {},
  );
  assert.deepEqual(
    validateEntity("students", { full_name: "  Lê   Thị  Hồng  " }),
    {},
  );
  assert.deepEqual(
    validateEntity("students", { full_name: "D'Angelo Trần-Văn" }),
    {},
  );
  for (const name of ["Nguyen Van 123", "An@#", "A", "---", "Bình!"])
    assert.ok(validateEntity("students", { full_name: name }).full_name, name);
});

test("số điện thoại 10 chữ số (BUG-SRV-002)", () => {
  for (const phone of [
    "0912345678",
    "0912 345 678",
    "+84912345678",
    "091-234-5678",
  ])
    assert.deepEqual(validateEntity("students", { phone }), {}, phone);
  for (const phone of [
    "09123abc78",
    "abc",
    "091234567",
    "09123456789",
    "1912345678",
  ])
    assert.ok(validateEntity("students", { phone }).phone, phone);
});

test("email đúng định dạng (BUG-SRV-005)", () => {
  for (const email of ["sv@hkdn.edu.vn", "a.b+c@gmail.com"])
    assert.deepEqual(validateEntity("students", { email }), {}, email);
  for (const email of [
    "abc",
    "a@b",
    "a@b.c",
    "a b@x.com",
    "@x.com",
    "a@.com",
    "a@x..com",
  ])
    assert.ok(validateEntity("students", { email }).email, email);
});

test("ngày học kỳ phải có thật, đúng khoảng năm và kết thúc sau bắt đầu (BUG-SRV-001)", () => {
  assert.ok(parseSemesterDate("29/02/2028"));
  assert.equal(parseSemesterDate("31/02/2027"), null);
  assert.equal(parseSemesterDate("2027/09/01"), null);
  assert.ok(parseSemesterDate("2027-09-01"));
  assert.deepEqual(
    validateEntity("courses", {
      semester_start_date: "01/09/2026",
      semester_end_date: "15/01/2027",
    }),
    {},
  );
  assert.ok(
    validateEntity("courses", { semester_start_date: "31/02/2027" })
      .semester_start_date,
  );
  assert.ok(
    validateEntity("courses", { semester_start_date: "01/09/1999" })
      .semester_start_date,
  );
  assert.ok(
    validateEntity("courses", { semester_end_date: "01/01/2002" })
      .semester_end_date,
  );
  assert.ok(
    validateEntity("courses", {
      semester_start_date: "01/09/2026",
      semester_end_date: "01/08/2026",
    }).semester_end_date,
  );
  assert.ok(
    validateEntity("courses", {
      semester_start_date: "01/09/2026",
      semester_end_date: "01/09/2026",
    }).semester_end_date,
  );
});

test("ô trống không bị báo lỗi định dạng", () => {
  assert.deepEqual(
    validateEntity("students", { full_name: "", email: "", phone: "" }),
    {},
  );
  assert.deepEqual(
    validateEntity("courses", {
      semester_start_date: "",
      semester_end_date: undefined,
    }),
    {},
  );
});

test("CSV báo đúng số dòng có lỗi", () => {
  const problems = validateImportRows("students", [
    {
      student_id: "SV1",
      full_name: "Nguyễn An",
      phone: "0912345678",
      email: "an@hkdn.edu.vn",
    },
    { student_id: "SV2", full_name: "Bình 2", phone: "abc", email: "sai" },
  ]);
  assert.equal(problems.length, 3);
  assert.ok(problems.every((line) => line.startsWith("Dòng 3 – ")));
});

test("CSV sinh viên: báo thiếu mã, thiếu tên, trùng mã trong file và tên có dấu chấm", () => {
  const problems = validateImportRows("students", [
    { student_id: "A1", full_name: "Nguyễn An" },
    { student_id: "A1", full_name: "" },
    { student_id: "", full_name: "Trần B." },
  ]);
  assert.equal(problems.length, 4);
  assert.match(problems[0], /Dòng 3 .* A1 trùng với dòng 2/);
  assert.match(problems.at(-1), /dấu chấm/);
});

test("thông báo lỗi ảnh từ server Nhóm 1", () => {
  assert.match(
    photoErrorMessage({
      code: "FACE_ALREADY_REGISTERED",
      details: { student_id: "SV001" },
    }),
    /sinh viên SV001/,
  );
  assert.match(
    photoErrorMessage({
      code: "FACE_ALREADY_REGISTERED",
      details: { student_id: null },
    }),
    /sinh viên khác/,
  );
  assert.equal(
    photoErrorMessage({
      code: "INVALID_FACE_IMAGE",
      message: "Face Service: Không phát hiện được khuôn mặt",
    }),
    "Không phát hiện được khuôn mặt",
  );
  assert.equal(
    photoErrorMessage({ code: "STUDENT_CONFLICT", message: "Đã tồn tại" }),
    "",
  );
});

test("lịch học đổi về dạng server Nhóm 1 đọc được (BUG-N5-006)", () => {
  assert.deepEqual(normalizeTimeSlot("Thứ 2 (07:30 - 09:30)"), {
    value: "Thứ 2 - 07:30 đến 09:30",
  });
  assert.deepEqual(normalizeTimeSlot("thứ 3 - 7:00 đến 9:15"), {
    value: "Thứ 3 - 07:00 đến 09:15",
  });
  assert.deepEqual(normalizeTimeSlot("CN (13:00–15:00)"), {
    value: "Chủ nhật - 13:00 đến 15:00",
  });
  assert.deepEqual(normalizeTimeSlot("  Chủ nhật   -  8:00 - 10:00 "), {
    value: "Chủ nhật - 08:00 đến 10:00",
  });
  assert.deepEqual(normalizeTimeSlot(""), { value: "" });
  assert.ok(normalizeTimeSlot("Thứ 2 (Ca 2)").error);
  assert.ok(normalizeTimeSlot("Thứ 8 - 07:00 đến 09:00").error);
  assert.ok(normalizeTimeSlot("Thứ 2 - 09:30 đến 07:30").error);
  assert.ok(normalizeTimeSlot("Thứ 2 - 25:00 đến 26:00").error);
  assert.ok(validateEntity("courses", { time_slot: "Thứ 2 (Ca 2)" }).time_slot);
  assert.deepEqual(
    validateEntity("courses", { time_slot: "Thứ 2 (07:30 - 09:30)" }),
    {},
  );
  assert.match(
    validateImportRows("subjects", [
      { subject_id: "M1", subject_name: "Môn", time_slot: "sáng thứ 2" },
    ])[0],
    /Dòng 2 – Lịch học/,
  );
});

test("lịch học gõ bằng bộ gõ tách dấu (NFD) vẫn nhận", () => {
  assert.deepEqual(
    normalizeTimeSlot("Thứ 4 (08:00 - 10:00)".normalize("NFD")),
    { value: "Thứ 4 - 08:00 đến 10:00" },
  );
});

test("trạng thái môn: chỉ nhận giá trị server đang dùng (BUG-SUB-025)", () => {
  for (const subject_status of ["ASSIGNED", "UNASSIGNED", "ACTIVE", ""])
    assert.deepEqual(validateEntity("courses", { subject_status }), {});
  assert.match(
    validateEntity("courses", { subject_status: "ABC123" }).subject_status,
    /Trạng thái không hợp lệ/,
  );
  assert.match(
    validateImportRows("subjects", [
      { subject_id: "M1", subject_name: "Môn", subject_status: "ABC123" },
    ])[0],
    /Dòng 2 – Trạng thái môn/,
  );
});

test("số tín chỉ, mô tả và lớp theo giới hạn server Nhóm 1", () => {
  for (const credits of ["", null, 1, "30"])
    assert.deepEqual(validateEntity("courses", { credits }), {}, credits);
  for (const credits of ["0", "31", "2.5", "-1", "abc"])
    assert.ok(validateEntity("courses", { credits }).credits, credits);
  assert.ok(
    validateEntity("courses", { description: "a".repeat(2001) }).description,
  );
  assert.ok(
    validateEntity("students", { class_name: "a".repeat(101) }).class_name,
  );
});

test('nhập CSV: chặn file sinh viên đưa vào trang Quản trị viên và ngược lại', async () => {
  const { importFileMismatch } = await import('./server/validation.js')
  const studentHeaders = ['student_id', 'full_name', 'email', 'phone', 'checkin_password', 'subject_id']
  assert.match(importFileMismatch('admin', studentHeaders), /Hãy nhập ở trang Sinh viên/)
  assert.match(importFileMismatch('admin', ['subject_id', 'subject_name']), /trang Môn học/)
  assert.match(importFileMismatch('students', ['email', 'full_name', 'password', 'role']), /trang Quản trị viên/)
  assert.equal(importFileMismatch('admin', ['email', 'full_name', 'password', 'phone', 'admin_code']), '')
  assert.equal(importFileMismatch('admin', ['email', 'full_name']), '')
  assert.equal(importFileMismatch('students', studentHeaders), '')
})

test('nhập CSV quản trị viên: báo dòng thiếu mật khẩu và dòng trùng email', async () => {
  const { adminRowsWithoutPassword, duplicateAdminRows } = await import('./server/validation.js')
  const rows = [{ email: 'a@x.vn', password: 'Admin@123' }, { email: 'b@x.vn', password: ' ' }, { email: 'A@x.vn' }]
  assert.deepEqual(adminRowsWithoutPassword(rows), [3, 4])
  assert.deepEqual(duplicateAdminRows(rows), ['Dòng 4 trùng email với dòng 2'])
})
