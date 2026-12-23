export const RESTORE_WORD = "KHOI PHUC";
// Nhận cả "khôi phục" có dấu vì bộ gõ tiếng Việt thường tự thêm dấu.
export const isRestoreConfirmed = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase() === RESTORE_WORD;

const TABLES = {
  students: "sinh viên",
  subjects: "môn học",
  admin: "quản trị viên",
  checkin_history: "lượt điểm danh",
};
export function backupCounts(counts = {}) {
  return Object.entries(TABLES)
    .map(([key, label]) => `${counts?.[key] ?? 0} ${label}`)
    .join(", ");
}

export function backupTime(value) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "không rõ thời gian";
  const pad = (number) => String(number).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ngày ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function fileSize(bytes) {
  if (!Number.isFinite(bytes)) return "Không rõ dung lượng";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

// Đọc thử file để hiện nội dung trước khi khôi phục; server vẫn tự kiểm tra checksum.
export async function readBackupFile(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("File không phải JSON hợp lệ.");
  }
  if (!data?.format_version || !data.tables || typeof data.tables !== "object")
    throw new Error("File này không phải bản sao lưu của hệ thống.");
  return {
    created_at: data.created_at,
    counts: Object.fromEntries(
      Object.entries(data.tables).map(([key, rows]) => [key, rows?.length]),
    ),
  };
}
