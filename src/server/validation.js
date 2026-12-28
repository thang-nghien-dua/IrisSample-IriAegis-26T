// Kiểm tra dữ liệu trước khi gửi server (BUG-SRV-001, 002, 003, 005 của Nhóm 6).
// Server Nhóm 1 vẫn phải tự kiểm tra; phần này chỉ chặn sớm và báo lỗi rõ cho người dùng.
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/;
const PHONE = /^(0|\+84)\d{9}$/;
const NAME = /^[\p{L}\p{M}]+([ .'-][\p{L}\p{M}]+)*\.?$/u;
const MIN_YEAR = 2020;
const maxYear = () => new Date().getFullYear() + 5;

const filled = (value) =>
  typeof value === "string"
    ? value.trim() !== ""
    : value !== undefined && value !== null;

// Nhận DD/MM/YYYY (hoặc YYYY-MM-DD server cũ trả về), trả Date hoặc null nếu sai định dạng hoặc ngày không tồn tại (31/02...).
export function parseSemesterDate(value) {
  const text = String(value || "").trim(),
    vn = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text),
    iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!vn && !iso) return null;
  const [day, month, year] = vn
    ? [Number(vn[1]), Number(vn[2]), Number(vn[3])]
    : [Number(iso[3]), Number(iso[2]), Number(iso[1])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : null;
}

function semesterError(value) {
  const date = parseSemesterDate(value);
  if (!date)
    return "Ngày không hợp lệ. Nhập đúng dạng DD/MM/YYYY và là ngày có thật.";
  const year = date.getUTCFullYear();
  if (year < MIN_YEAR || year > maxYear())
    return `Năm học kỳ phải từ ${MIN_YEAR} đến ${maxYear()}.`;
  return "";
}

// Lịch học (time_slot): server Nhóm 1 (attendance-summary) chỉ đọc được dạng "Thứ 2 - 07:30 đến 09:30" (BUG-N5-006).
// Web nhận thêm dạng cũ trong OpenAPI "Thứ 2 (07:30 - 09:30)" rồi đổi về dạng server đọc được.
const SLOT_DAY = "(Thứ\\s*[2-7]|Chủ\\s*nhật|CN)",
  SLOT_TIME = "(\\d{1,2}):(\\d{2})";
const SLOT_FORMATS = [
  new RegExp(
    `^${SLOT_DAY}\\s*-\\s*${SLOT_TIME}\\s*(?:đến|-|–)\\s*${SLOT_TIME}$`,
    "iu",
  ),
  new RegExp(
    `^${SLOT_DAY}\\s*\\(\\s*${SLOT_TIME}\\s*(?:đến|-|–)\\s*${SLOT_TIME}\\s*\\)$`,
    "iu",
  ),
];
export const TIME_SLOT_EXAMPLE = "Thứ 2 - 07:30 đến 09:30";
const pad = (value) => String(value).padStart(2, "0");
// Trả { value: dạng chuẩn } hoặc { error }. Chuỗi rỗng là hợp lệ (lịch học không bắt buộc).
export function normalizeTimeSlot(raw) {
  const text = String(raw ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ");
  if (!text) return { value: "" };
  const match = SLOT_FORMATS.map((format) => format.exec(text)).find(Boolean);
  if (!match) return { error: `Lịch học phải có dạng "${TIME_SLOT_EXAMPLE}".` };
  const [, dayText, h1, m1, h2, m2] = match;
  const day = dayText.replace(/\s+/g, "").toLowerCase();
  const dayLabel =
    day === "cn" || day === "chủnhật" ? "Chủ nhật" : `Thứ ${day.slice(-1)}`;
  const minutes = [
    [h1, m1],
    [h2, m2],
  ].map(([h, m]) => Number(h) * 60 + Number(m));
  if (
    [h1, h2].some((h) => Number(h) > 23) ||
    [m1, m2].some((m) => Number(m) > 59)
  )
    return { error: "Giờ học không hợp lệ (giờ 0–23, phút 0–59)." };
  if (minutes[1] <= minutes[0])
    return { error: "Giờ kết thúc phải sau giờ bắt đầu." };
  return { value: `${dayLabel} - ${pad(h1)}:${m1} đến ${pad(h2)}:${m2}` };
}

// Ba trạng thái môn server Nhóm 1 chấp nhận, giá trị khác trả lỗi 422 (BUG-SUB-025).
export const SUBJECT_STATUSES = {
  ASSIGNED: "Đã phân công",
  UNASSIGNED: "Chưa phân công",
  ACTIVE: "Đang hoạt động",
};

export function phoneValue(value) {
  return String(value || "").replace(/[\s.-]/g, "");
}

// Trả về { tên_trường: 'thông báo' }; rỗng nghĩa là hợp lệ. Chỉ kiểm tra trường có giá trị.
export function validateEntity(entity, values) {
  const errors = {};
  const text = (key) =>
    String(values[key] ?? "")
      .trim()
      .replace(/\s+/g, " ");
  if (
    filled(values.full_name) &&
    (!NAME.test(text("full_name")) ||
      text("full_name").length < 2 ||
      text("full_name").length > 100)
  )
    errors.full_name =
      "Họ tên chỉ gồm chữ cái và khoảng trắng, từ 2 đến 100 ký tự.";
  // Server Nhóm 1 từ chối dấu chấm trong họ tên sinh viên (đã thử ngày 08/12).
  else if (entity === "students" && text("full_name").includes("."))
    errors.full_name =
      "Họ tên sinh viên không được có dấu chấm, hãy viết đầy đủ.";
  if (filled(values.email) && !EMAIL.test(text("email")))
    errors.email = "Email không đúng định dạng, ví dụ: ten@truong.edu.vn.";
  if (filled(values.phone) && !PHONE.test(phoneValue(values.phone)))
    errors.phone = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 (hoặc +84).";
  if (text("class_name").length > 100)
    errors.class_name = "Tên lớp tối đa 100 ký tự.";
  if (String(values.description ?? "").trim().length > 2000)
    errors.description = "Mô tả tối đa 2000 ký tự.";
  if (entity === "courses" || entity === "subjects") {
    if (
      filled(values.credits) &&
      !(
        /^\d+$/.test(text("credits")) &&
        values.credits >= 1 &&
        values.credits <= 30
      )
    )
      errors.credits = "Số tín chỉ là số nguyên từ 1 đến 30.";
    for (const key of ["semester_start_date", "semester_end_date"])
      if (filled(values[key])) {
        const error = semesterError(text(key));
        if (error) errors[key] = error;
      }
    if (
      filled(values.subject_status) &&
      !Object.keys(SUBJECT_STATUSES).includes(text("subject_status"))
    )
      errors.subject_status = `Trạng thái không hợp lệ. Chỉ nhận: ${Object.keys(SUBJECT_STATUSES).join(", ")}.`;
    const start = parseSemesterDate(values.semester_start_date),
      end = parseSemesterDate(values.semester_end_date);
    if (filled(values.time_slot)) {
      const slot = normalizeTimeSlot(values.time_slot);
      if (slot.error) errors.time_slot = slot.error;
    }
    if (
      start &&
      end &&
      !errors.semester_start_date &&
      !errors.semester_end_date &&
      end <= start
    )
      errors.semester_end_date = "Ngày kết thúc phải sau ngày bắt đầu học kỳ.";
  }
  return errors;
}

// Kiểm tra mọi dòng CSV trước khi gửi; trả danh sách lỗi dạng "Dòng 3 – Email: ...".
const LABELS = {
  full_name: "Họ tên",
  email: "Email",
  phone: "Số điện thoại",
  semester_start_date: "Bắt đầu học kỳ",
  semester_end_date: "Kết thúc học kỳ",
  time_slot: "Lịch học",
  subject_status: "Trạng thái môn",
  class_name: "Lớp",
  description: "Mô tả",
};
export function validateImportRows(type, rows) {
  const seen = new Map();
  return rows.flatMap((row, index) => {
    const line = index + 2,
      problems = [];
    if (type === "students") {
      const id = String(row.student_id ?? "").trim();
      if (!id)
        problems.push(`Dòng ${line} – Mã sinh viên: không được để trống.`);
      else if (seen.has(id))
        problems.push(
          `Dòng ${line} – Mã sinh viên: ${id} trùng với dòng ${seen.get(id)}.`,
        );
      else seen.set(id, line);
      if (!String(row.full_name ?? "").trim())
        problems.push(`Dòng ${line} – Họ tên: không được để trống.`);
    }
    return [
      ...problems,
      ...Object.entries(validateEntity(type, row)).map(
        ([key, message]) => `Dòng ${line} – ${LABELS[key] || key}: ${message}`,
      ),
    ];
  });
}

// Tổng số dòng hợp lệ và dòng lỗi để hiện trước khi gửi. Một dòng có nhiều lỗi chỉ tính một lần.
export function importSummary(type, rows) {
  const problems = validateImportRows(type, rows);
  const invalid = new Set(
    problems.map((problem) => problem.slice(0, problem.indexOf(" – "))),
  ).size;
  return { total: rows.length, valid: rows.length - invalid, invalid, problems };
}

// Lỗi liên quan tới ảnh khi thêm/sửa sinh viên. Trả '' nếu lỗi không thuộc phần ảnh.
export function photoErrorMessage(error) {
  if (error?.code === "FACE_ALREADY_REGISTERED") {
    const id = error.details?.student_id;
    // Server không trả mã khi giảng viên không phụ trách sinh viên bị trùng.
    return `Khuôn mặt này đã đăng ký cho sinh viên ${id || "khác"}, hãy chụp ảnh của chính sinh viên.`;
  }
  let message = String(error?.message || "");
  const fromFaceService = /^Face Service:\s*/.test(message);
  if (
    !fromFaceService &&
    ![
      "INVALID_FACE_IMAGE",
      "INVALID_PHOTO",
      "FACE_SERVICE_TIMEOUT",
      "FACE_SERVICE_UNAVAILABLE",
    ].includes(error?.code)
  )
    return "";
  message = message.replace(/^Face Service:\s*/, "").trim();
  if (message.startsWith("{")) {
    try {
      message = JSON.parse(message).detail || message;
    } catch {
      /* giữ nguyên thông báo gốc */
    }
  }
  return message;
}

// Lỗi khi đăng ký hoặc xác thực khuôn mặt của tài khoản.
export function adminFaceErrorMessage(error) {
  if (error?.code === "FACE_ALREADY_REGISTERED")
    return `Khuôn mặt này đã đăng ký cho tài khoản ${error.details?.admin_id || "khác"}.`;
  return photoErrorMessage(error) || error.message;
}

// Nhận diện file nhập nhầm trang dựa vào cột đặc trưng. Server Nhóm 1 xử lý theo `type` web gửi,
// nên file sinh viên đưa vào trang Quản trị viên sẽ thành tài khoản giảng viên với mật khẩu mặc định.
const IMPORT_PAGES = { students: 'Sinh viên', subjects: 'Môn học', admin: 'Quản trị viên' }
export function importFileMismatch(type, headers) {
  const has = key => headers.includes(key)
  const detected = has('student_id') || has('checkin_password') ? 'students' : has('subject_name') ? 'subjects' : has('admin_id') || has('role') || has('password') ? 'admin' : ''
  if (!detected || detected === type) return ''
  return `File này có cột của danh sách ${IMPORT_PAGES[detected].toLowerCase()}, không phải ${IMPORT_PAGES[type].toLowerCase()}. Hãy nhập ở trang ${IMPORT_PAGES[detected]}.`
}

// Dòng tài khoản quản trị không có mật khẩu: server đặt mật khẩu mặc định cho tài khoản mới.
export function adminRowsWithoutPassword(rows) {
  return rows.flatMap((row, index) => filled(row.password) ? [] : [index + 2])
}

// Server bỏ qua dòng trùng email/admin_id trong cùng file; báo sớm để người dùng sửa trước khi gửi.
export function duplicateAdminRows(rows) {
  const seen = new Map(), problems = []
  rows.forEach((row, index) => ['email', 'admin_id'].forEach(key => {
    const value = String(row[key] ?? '').trim().toLowerCase()
    if (!value) return
    if (seen.has(key + ':' + value)) problems.push(`Dòng ${index + 2} trùng ${key} với dòng ${seen.get(key + ':' + value)}`)
    else seen.set(key + ':' + value, index + 2)
  }))
  return problems
}
