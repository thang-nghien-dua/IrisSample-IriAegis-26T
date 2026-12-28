import { useEffect, useState } from "react";
import { Button, DataTable, Dialog, Field, Notice } from "../ui";
import { useServer } from "./Session.jsx";
import { useTask } from "./use-task.js";
import { RequestError } from "./common.jsx";
import {
  adminRowsWithoutPassword,
  duplicateAdminRows,
  importFileMismatch,
  importSummary,
} from "./validation.js";
import { csvText, download, parseCSV } from "../portal/csv.js";

const terminal = ["finished", "failed", "stopped", "canceled"];
const labels = {
  queued: "Đang chờ xử lý",
  started: "Đang xử lý",
  deferred: "Đang chờ",
  scheduled: "Đã lên lịch",
  finished: "Đã xử lý",
  failed: "Xử lý thất bại",
  stopped: "Đã dừng",
  canceled: "Đã hủy",
};
export function JobProgress({ id, onFinished, kind = "generic" }) {
  const { api } = useServer(),
    [job, setJob] = useState(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const result = await api.request(`/jobs/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setJob(result);
        setError("");
        if (result.status === "finished") onFinished?.(result);
        if (!terminal.includes(result.status)) timer = setTimeout(poll, 2000);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      }
    }
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, id, retry, onFinished]);
  const smtpStatus = job?.result?.smtp_status;
  const emailTitle =
    kind === "email" && job?.status === "finished"
      ? smtpStatus === "sent"
        ? "Email đã gửi"
        : "Tác vụ email đã xử lý"
      : null;
  let emailNotice = null;
  if (kind === "email" && job?.status === "finished") {
    if (smtpStatus === "sent")
      emailNotice = {
        tone: "success",
        title: "Email đã được gửi",
        text: "Email đã được gửi đi thành công.",
      };
    else if (smtpStatus === "simulated_no_smtp_config")
      emailNotice = {
        tone: "warning",
        title: "Chưa gửi được email",
        text: "Máy chủ chưa cấu hình SMTP.",
      };
    else if (smtpStatus === "skipped_no_recipients")
      emailNotice = {
        tone: "warning",
        title: "Chưa gửi được email",
        text: "Không có người nhận phù hợp.",
      };
    else if (
      typeof smtpStatus === "string" &&
      smtpStatus.startsWith("smtp_error:")
    )
      emailNotice = {
        tone: "warning",
        title: "Chưa gửi được email",
        text:
          "Máy chủ email báo lỗi: " +
          smtpStatus.slice("smtp_error:".length).trim(),
      };
    else
      emailNotice = {
        tone: "warning",
        title: "Chưa xác nhận gửi email",
        text: smtpStatus
          ? "Trạng thái SMTP chưa được nhận diện: " + smtpStatus
          : "Chưa nhận được xác nhận email đã gửi đi.",
      };
  }
  return (
    <section className="server-job" aria-live="polite">
      <h3>
        {emailTitle ||
          (job ? labels[job.status] || job.status : "Đang kiểm tra tiến độ…")}
      </h3>
      <p className="ui-hint">Mã tác vụ: {id}</p>
      <RequestError error={error} />
      {error && (
        <Button
          variant="secondary"
          onClick={() => setRetry((value) => value + 1)}
        >
          Kiểm tra lại tác vụ
        </Button>
      )}
      {emailNotice && (
        <Notice tone={emailNotice.tone} title={emailNotice.title}>
          {emailNotice.text}
        </Notice>
      )}
      {job?.result && (
        <>
          {Number.isFinite(job.result.imported) && (
            <p>
              {job.result.imported} đã nhập · {job.result.updated ?? 0} cập nhật
              · {job.result.skipped ?? 0} bỏ qua
            </p>
          )}
          {job.result.errors?.length > 0 && (
            <Notice
              tone={
                job.result.imported || job.result.updated ? "warning" : "danger"
              }
              title={
                job.result.imported || job.result.updated
                  ? "Một số dòng chưa nhập được"
                  : "Không nhập được dòng nào"
              }
            >
              <ul className="server-job-rows">
                {job.result.errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </Notice>
          )}
        </>
      )}
      {job && ["failed", "stopped", "canceled"].includes(job.status) && (
        <Notice tone="danger">
          Tác vụ chưa hoàn tất.{" "}
          {/ValueError: (.+)\s*$/.exec(job.error || "")?.[1]} Kiểm tra dữ liệu
          và báo lại kèm mã tác vụ ở trên.
        </Notice>
      )}
      {job?.error && (
        <details className="server-filters">
          <summary>Chi tiết lỗi</summary>
          <pre className="server-job-error">{job.error}</pre>
        </details>
      )}
    </section>
  );
}
// Cột server đọc được nhưng không đưa vào file mẫu.
const extraColumns = ["uuid", "enrollment_status"];
const headers = {
  students: [
    "student_id",
    "full_name",
    "phone",
    "email",
    "checkin_password",
    "subject_id",
    "class_name",
  ],
  subjects: [
    "subject_id",
    "subject_name",
    "time_slot",
    "created_by",
    "instructor_id",
    "subject_status",
    "semester_start_date",
    "semester_end_date",
  ],
  admin: [
    "admin_id",
    "email",
    "full_name",
    "password",
    "phone",
    "date_of_birth",
    "gender",
    "role",
    "admin_code",
    "description",
  ],
};
const REQUIRED = {
  students: ["student_id", "full_name"],
  subjects: ["subject_id", "subject_name"],
  admin: ["email", "full_name"],
};
export function ImportJob({ type, initialSubjectId = "", onClose }) {
  const { api } = useServer(),
    task = useTask();
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState([]),
    [jobId, setJobId] = useState(""),
    [summary, setSummary] = useState(null),
    [ignored, setIgnored] = useState([]),
    [noPassword, setNoPassword] = useState([]);
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  async function choose(next) {
    setFile(null);
    setPreview([]);
    setSummary(null);
    setIgnored([]);
    setNoPassword([]);
    task.setError("");
    if (!next) return;
    try {
      if (next.size > 1000000)
        throw new Error(
          "Chọn file CSV tối đa 1 MB, không quá 500 dòng cho bản Web này.",
        );
      const rows = parseCSV(await next.text());
      if (!rows.length) throw new Error("File chưa có dòng dữ liệu.");
      // Chặn file sinh viên/môn học đưa nhầm vào trang khác (và ngược lại).
      const mismatch = importFileMismatch(
        type,
        Object.keys(rows[0]).map((key) => key.trim().toLowerCase()),
      );
      if (mismatch) throw new Error(mismatch);
      const required = REQUIRED[type];
      const columns = Object.keys(rows[0]),
        missing = required.filter((key) => !columns.includes(key));
      if (missing.length)
        throw new Error(
          `Thiếu cột bắt buộc: ${missing.join(", ")}.${columns.some((key) => key.includes(";")) ? " File đang ngăn cách bằng dấu chấm phẩy, hãy lưu lại dạng CSV ngăn cách bằng dấu phẩy." : " Tên cột phải viết đúng như file mẫu."}`,
        );
      // Server xóa ảnh đang có của sinh viên khi cột photo_path để trống.
      if (type === "students" && columns.includes("photo_path"))
        throw new Error(
          "Hãy xóa cột photo_path: cột này có thể làm mất ảnh sinh viên đã lưu. Thêm ảnh trong form Sửa sinh viên.",
        );
      const { problems: rowProblems, ...counts } = importSummary(type, rows);
      const problems = [
        ...rowProblems,
        ...(type === "admin" ? duplicateAdminRows(rows) : []),
      ];
      setSummary(counts);
      if (problems.length)
        throw new Error(
          `File có ${problems.length} lỗi, sửa rồi chọn lại: ${problems
            .slice(0, 5)
            .map((problem) => problem.replace(/\.$/, ""))
            .join("; ")}${problems.length > 5 ? "; …" : "."}`,
        );
      if (type === "students")
        setIgnored(
          columns.filter(
            (key) =>
              !headers.students.includes(key) && !extraColumns.includes(key),
          ),
        );
      setFile(next);
      setPreview(rows.slice(0, 5).map((row, id) => ({ ...row, id })));
      if (type === "admin") setNoPassword(adminRowsWithoutPassword(rows));
    } catch (error) {
      task.setError(error.message);
    }
  }
  return (
    <Dialog
      open
      title="Nhập CSV"
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={task.busy} onClick={onClose}>
            Đóng
          </Button>
          {!jobId && (
            <Button
              disabled={!file}
              busy={task.busy}
              onClick={() =>
                task.run(async (signal) => {
                  if (type === "students" && subjectId.trim())
                    await api
                      .request(
                        `/subjects/${encodeURIComponent(subjectId.trim())}`,
                        { signal },
                      )
                      .catch((error) => {
                        throw error.status === 404
                          ? new Error(
                              `Không tìm thấy môn ${subjectId.trim()}. Kiểm tra lại mã môn ghi danh.`,
                            )
                          : error;
                      });
                  const body = new FormData();
                  body.set("type", type);
                  body.set("file", file);
                  if (type === "students" && subjectId.trim())
                    body.set("subject_id", subjectId.trim());
                  const result = await api.request("/import/csv", {
                    method: "POST",
                    body,
                    signal,
                  });
                  if (!result.job_id)
                    throw new Error(
                      "Chưa nhận được mã tác vụ. Kiểm tra trước khi gửi lại file.",
                    );
                  setJobId(result.job_id);
                })
              }
            >
              Gửi file để xử lý
            </Button>
          )}
        </>
      }
    >
      <RequestError error={task.error} />
      {jobId ? (
        <>
          <p>Đã nhận file. Đóng cửa sổ không hủy tác vụ đang chạy.</p>
          <JobProgress id={jobId} />
        </>
      ) : (
        <div className="portal-form">
          <Button
            variant="quiet"
            onClick={() =>
              download(csvText(headers[type], []), `mau-${type}.csv`)
            }
          >
            Tải mẫu CSV
          </Button>
          {type === "students" && (
            <Field
              label="Mã môn ghi danh (tùy chọn)"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              hint="Áp dụng cho file nhập sinh viên khi muốn ghi danh vào một môn."
            />
          )}
          <p className="ui-hint">
            Cột bắt buộc: {REQUIRED[type].join(", ")}. Giữ đúng tên cột như file
            mẫu. Trong Excel, lưu dạng “CSV UTF-8 (Comma delimited)” để không
            lỗi dấu tiếng Việt.
          </p>
          <Field
            label="File CSV UTF-8"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => choose(e.target.files?.[0])}
          />
          {summary && (
            <p role="status">
              {summary.total} dòng · {summary.valid} hợp lệ · {summary.invalid}{" "}
              lỗi
              {summary.invalid > 0
                ? ". Sửa các dòng lỗi rồi chọn lại file."
                : ""}
            </p>
          )}
          {noPassword.length > 0 && (
            <Notice
              tone="warning"
              title={`${noPassword.length} tài khoản chưa có mật khẩu`}
            >
              Hệ thống sẽ đặt mật khẩu mặc định 123456 cho tài khoản mới ở dòng{" "}
              {noPassword.slice(0, 10).join(", ")}
              {noPassword.length > 10 ? "…" : ""}. Thêm cột password nếu không
              muốn dùng mật khẩu này.
            </Notice>
          )}
          {ignored.length > 0 && (
            <Notice tone="warning" title="Có cột sẽ bị bỏ qua">
              {ignored.join(", ")}. Đối chiếu tên cột với file mẫu.
            </Notice>
          )}
          {preview.length > 0 && (
            <>
              <p>
                Xem trước {preview.length} dòng đầu; từng dòng sẽ được kiểm tra
                khi nhập.
                {type === "students"
                  ? " Mã sinh viên đã có sẽ được cập nhật theo file."
                  : ""}
              </p>
              <DataTable
                caption="Xem trước CSV"
                rows={preview}
                columns={headers[type]
                  .slice(0, 3)
                  .map((key) => ({ key, label: key }))}
              />
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
