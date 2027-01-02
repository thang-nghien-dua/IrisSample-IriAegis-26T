import { cameraDiagnosticsEnabled } from "../ui/development.js";
import { attendanceBody, faceRejectionMessage } from "./contract.js";
import { timeSlotLabel } from "./labels.js";
import { SubjectCount } from "./SubjectCount.jsx";
import { SubjectPicker } from "./SubjectPicker.jsx";
import { LiveAttendance } from "./LiveAttendance.jsx";
import { QrAttendance } from "./QrAttendance.jsx";
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  LoadingState,
  PageHeader,
  SearchField,
} from "../ui";
import CameraApp from "../App.jsx";
import { useTask } from "./use-task.js";
import { today } from "./date.js";

import { useServer } from "./Session.jsx";
import { useAllPages, useResource, useStepFocus } from "./hooks.js";
import { queryString, unwrap } from "./client.js";
import { Pager, RequestError, ResourceState } from "./common.jsx";
import SessionContext from "../ui/SessionContext.jsx";
import { Camera, Info, Pencil, QrCode } from "../ui/icons";

// Tìm không phân biệt hoa thường và dấu tiếng Việt.
const searchText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

export function ServerAttendance({ params }) {
  const [course, setCourse] = useState(params.get("course") || ""),
    [date, setDate] = useState(
      // Liên kết từ báo cáo mang theo ngày đang xem.
      /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "")
        ? params.get("date")
        : today(),
    ),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null),
    // live: "face" (điểm danh trực tiếp) hoặc "qr" (mở mã QR cho lớp).
    [live, setLive] = useState(""),
    [sessionOpen, setSessionOpen] = useState(false);
  const opener = useRef(null),
    workflowHash = useRef(""),
    restoreFocus = useRef(false),
    listHeading = useRef(null);
  // Tải cả lớp để số đã/chưa ghi nhận và bộ lọc đúng cho mọi trang (UX-019).
  const students = useAllPages(
    course && !sessionOpen
      ? `/subjects/${encodeURIComponent(course)}/students`
      : null,
    "student_id",
  );
  const subject = useResource(
    course ? `/subjects/${encodeURIComponent(course)}` : null,
  );
  const receipts = useAllPages(
    course && date && !sessionOpen
      ? "/attendance" + queryString({ subject_id: course, date })
      : null,
    "checkin_id",
  );
  const subjectRow = subject.data ? unwrap(subject.data, "subject") : null;
  const subjectName = subjectRow?.subject_name || "";
  const checked = new Map(
    (receipts.data?.items || []).map((row) => [row.student_id, row]),
  );
  const known = !!receipts.data;
  const roster = students.data?.items || [];
  const recorded = roster.filter((row) => checked.has(row.student_id)).length;
  const keyword = searchText(search);
  const matches = roster.filter(
    (row) =>
      (filter === "all" ||
        checked.has(row.student_id) === (filter === "recorded")) &&
      (!keyword ||
        [row.student_id, row.full_name, row.email].some((value) =>
          searchText(value).includes(keyword),
        )),
  );
  // Lọc "Chưa ghi nhận" rồi điểm danh xong có thể làm trang cuối trống.
  const start = offset < matches.length ? offset : 0;
  function restoreList() {
    restoreFocus.current = "waiting";
    setSelected(null);
    setLive("");
    receipts.reload();
  }
  useEffect(() => {
    if (!restoreFocus.current || selected || live) return;
    if (receipts.loading) {
      restoreFocus.current = "ready";
      return;
    }
    if (restoreFocus.current !== "ready") return;
    // Wait for WebKit to commit visibility/history restoration before focusing.
    const frame = requestAnimationFrame(() => {
      restoreFocus.current = false;
      const target =
        opener.current?.isConnected && !opener.current.disabled
          ? opener.current
          : listHeading.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selected, live, receipts.loading]);
  useEffect(() => {
    const onPop = () => {
      if (window.location.hash !== workflowHash.current) return;
      const entry = window.history.state?.aegisAttendance;
      if (entry) setSelected(entry);
      else if (window.history.state?.aegisLive)
        setLive(window.history.state.aegisLive);
      else restoreList();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function choose(row, event) {
    opener.current = event.currentTarget;
    workflowHash.current = window.location.hash;
    window.history.pushState(
      {
        aegisAttendance: {
          student_id: row.student_id,
          full_name: row.full_name,
        },
      },
      "",
      window.location.href,
    );
    setSelected(row);
  }
  function openLive(event, mode) {
    opener.current = event.currentTarget;
    workflowHash.current = window.location.hash;
    window.history.pushState({ aegisLive: mode }, "", window.location.href);
    setLive(mode);
  }
  function leave() {
    if (
      window.history.state?.aegisAttendance ||
      window.history.state?.aegisLive
    )
      window.history.back();
    else restoreList();
  }
  return (
    <>
      <div className="attendance-workspace" hidden={!!selected || !!live}>
        <div ref={listHeading} tabIndex={-1}>
          <PageHeader title="Điểm danh" />
        </div>
        <SessionContext
          title={subjectName || course || "Chọn môn học"}
          subtitle={
            course ? `${course} · ${date.split("-").reverse().join("/")}` : ""
          }
          label={course ? "Đổi buổi học" : "Chọn buổi học"}
          actionLabel={course ? "Đổi buổi học" : "Chọn"}
          confirmDisabled={!course || !date}
          onOpenChange={setSessionOpen}
        >
          <SubjectPicker
            value={course}
            onChange={(value) => {
              setCourse(value);
              setOffset(0);
              setSearch("");
              setQuery("");
              setFilter("all");
            }}
          />
          {course && (
            <p className="session-schedule">
              {subject.loading
                ? "Đang tải lịch học…"
                : subject.error || timeSlotLabel(subjectRow?.time_slot)}
              {" · "}
              <SubjectCount id={course} fallback="Chưa có sĩ số" />
            </p>
          )}
          <Field
            type="date"
            label="Ngày điểm danh"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setOffset(0);
            }}
          />
        </SessionContext>
        {!sessionOpen && course ? (
          <>
            <div className="attendance-live-actions">
              {[
                ["face", "Điểm danh trực tiếp", Camera],
                ["qr", "Mở mã QR", QrCode],
              ].map(([mode, label, icon]) => (
                <Button
                  key={mode}
                  className="attendance-live-button"
                  variant={mode === "qr" ? "secondary" : "primary"}
                  icon={icon}
                  aria-describedby={
                    date !== today() ? "attendance-live-today" : undefined
                  }
                  disabled={
                    date !== today() ||
                    receipts.loading ||
                    !!receipts.error ||
                    !roster.length
                  }
                  onClick={(event) => openLive(event, mode)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {date !== today() && (
              <small
                id="attendance-live-today"
                className="portal-block-muted attendance-live-hint"
              >
                Điểm danh trực tiếp và mã QR chỉ dùng cho hôm nay. Ngày khác dùng điểm
                danh từng người hoặc thủ công.
              </small>
            )}
            <form
              className="server-search"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(query);
                setOffset(0);
              }}
            >
              <SearchField
                placeholder="Tìm sinh viên…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button type="submit" variant="secondary">
                Tìm kiếm
              </Button>
            </form>
            <RequestError error={receipts.error} />
            {receipts.error && (
              <Button variant="quiet" onClick={receipts.reload}>
                Tải lại lượt đã ghi nhận
              </Button>
            )}
            <ResourceState resource={students}>
              {(data) => (
                <>
                  <AttendanceProgress
                    total={data.total}
                    recorded={known ? recorded : null}
                  />
                  <div
                    className="attendance-status-filters"
                    role="group"
                    aria-label="Lọc theo trạng thái ghi nhận"
                  >
                    {[
                      ["all", "Tất cả", data.total],
                      ["recorded", "Đã ghi nhận", recorded],
                      ["missing", "Chưa ghi nhận", data.total - recorded],
                    ].map(([value, label, count]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={filter === value}
                        disabled={value !== "all" && !known}
                        onClick={() => {
                          setFilter(value);
                          setOffset(0);
                        }}
                      >
                        {label} ({value === "all" || known ? count : "…"})
                      </button>
                    ))}
                  </div>
                  {filter !== "all" && receipts.loading && (
                    <LoadingState label="Đang tải lượt đã ghi nhận…" />
                  )}
                  {(filter === "all" || known) && (
                    <DataTable
                      rowKey="student_id"
                      caption="Danh sách điểm danh"
                      variant="attendance-list attendance-roster"
                      rows={matches.slice(start, start + 25)}
                      columns={[
                        {
                          key: "full_name",
                          label: "Sinh viên",
                          render: (row) => (
                            <span>
                              <strong>{row.full_name || row.student_id}</strong>
                              <small className="portal-block-muted">
                                MSSV: {row.student_id}
                              </small>
                            </span>
                          ),
                        },
                        {
                          key: "status",
                          label: "Trạng thái",
                          render: (row) =>
                            checked.has(row.student_id) ? (
                              <span className="attendance-receipt">
                                <Badge tone="success">
                                  Đã ghi nhận{" "}
                                  <time>
                                    {checked.get(row.student_id).checkin_time ||
                                      "—"}
                                  </time>
                                </Badge>
                              </span>
                            ) : known ? (
                              <Badge tone="warning">Chưa ghi nhận</Badge>
                            ) : (
                              "…"
                            ),
                        },
                        {
                          key: "actions",
                          label: "Thao tác",
                          render: (row) =>
                            checked.has(row.student_id) ? null : (
                              <Button
                                variant="secondary"
                                disabled={
                                  !date || receipts.loading || !!receipts.error
                                }
                                onClick={(event) => choose(row, event)}
                              >
                                Điểm danh
                              </Button>
                            ),
                        },
                      ]}
                      empty={
                        <EmptyState
                          title={
                            filter === "missing" && !keyword && data.total
                              ? "Cả lớp đã được ghi nhận"
                              : filter === "recorded" && !keyword && data.total
                                ? "Chưa có sinh viên nào được ghi nhận"
                                : "Chưa có sinh viên phù hợp"
                          }
                          action={
                            data.total ? null : (
                              <a
                                href={`#/app/courses/${encodeURIComponent(course)}`}
                              >
                                Mở danh sách ghi danh
                              </a>
                            )
                          }
                        />
                      }
                    />
                  )}
                  {(filter === "all" || known) && (
                    <Pager
                      total={matches.length}
                      offset={start}
                      onChange={setOffset}
                    />
                  )}
                </>
              )}
            </ResourceState>
          </>
        ) : !sessionOpen ? (
          <EmptyState title="Chọn môn để điểm danh" />
        ) : null}
      </div>
      {live === "qr" && (
        <QrAttendance
          course={course}
          subjectName={subjectName}
          schedule={timeSlotLabel(subjectRow?.time_slot)}
          onBack={leave}
        />
      )}
      {live === "face" && (
        <LiveAttendance
          course={course}
          date={date}
          subjectName={subjectName}
          roster={roster}
          recorded={
            new Map(
              [...checked].map(([id, row]) => [id, row.checkin_time || "—"]),
            )
          }
          onBack={leave}
        />
      )}
      {selected && (
        <AttendanceStep
          student={selected}
          course={course}
          date={date}
          onBack={leave}
        />
      )}
    </>
  );
}
function AttendanceProgress({ total, recorded }) {
  const known = recorded !== null;
  return (
    <section className="attendance-progress" aria-label="Tiến độ điểm danh">
      <dl>
        <div>
          <dt>Sĩ số</dt>
          <dd>{total}</dd>
        </div>
        <div className="is-recorded">
          <dt>Đã ghi nhận</dt>
          <dd>{known ? recorded : "…"}</dd>
        </div>
        <div className="is-missing">
          <dt>Chưa ghi nhận</dt>
          <dd>{known ? total - recorded : "…"}</dd>
        </div>
      </dl>
      <progress
        aria-label="Đã ghi nhận"
        max={total || 1}
        value={known ? recorded : 0}
      />
    </section>
  );
}
function AttendanceStep({ student, course, date, onBack }) {
  const diagnostics = cameraDiagnosticsEnabled();
  const { api, actor } = useServer(),
    task = useTask();
  const [step, setStep] = useState("review"),
    [result, setResult] = useState(null),
    [photo, setPhoto] = useState(null);
  const [manualConfirmOpen, setManualConfirmOpen] = useState(false);
  const [livenessEvidence, setLivenessEvidence] = useState(null);
  const [retakeOnly, setRetakeOnly] = useState(false);
  const focus = useStepFocus(step),
    attempt = useRef(null);
  const attemptKey = `aegis.pending-checkin:${api.baseURL}:${actor.admin_id}:${course}:${student.student_id}:${date}`;
  // Giữ giờ + UUID chỉ khi chưa biết server đã ghi hay chưa (mạng, timeout, 5xx).
  // Server từ chối rõ ràng (4xx) thì lần sau là lượt mới, lấy giờ mới.
  function forgetIfRejected(error) {
    const status = error?.status;
    if (
      !(status >= 400 && status < 500) ||
      [408, 409, 425, 429].includes(status)
    )
      return;
    attempt.current = null;
    try {
      sessionStorage.removeItem(attemptKey);
    } catch {
      /* Không còn bản chốt để xóa. */
    }
  }
  function record(image = photo) {
    setRetakeOnly(false);
    task.run(async (signal) => {
      if (!image) throw new Error("Chưa có ảnh khuôn mặt để gửi lên server.");
      // Freeze the payload as well as UUID. Timeout/retry must not create another check-in.
      if (!attempt.current) {
        try {
          const pending = JSON.parse(
            sessionStorage.getItem(attemptKey) || "null",
          );
          if (
            pending?.uuid &&
            pending.student_id === student.student_id &&
            pending.subject_id === course &&
            pending.checkin_date === date
          )
            attempt.current = pending;
        } catch {
          /* No resumable request. */
        }
        attempt.current ||= {
          student_id: student.student_id,
          subject_id: course,
          checkin_date: date,
          checkin_time: new Date().toTimeString().slice(0, 8),
          uuid: crypto.randomUUID(),
        };
        try {
          sessionStorage.setItem(attemptKey, JSON.stringify(attempt.current));
        } catch {
          /* Retry remains stable while the screen is mounted. */
        }
      }
      const imageBlob = await (await fetch(image)).blob();
      const body = new FormData();
      body.set("image", imageBlob, "face.jpg");
      Object.entries(attendanceBody(attempt.current)).forEach(([key, value]) =>
        body.set(key, value),
      );
      let response;
      try {
        response = await api.request("/attendance/face", {
          method: "POST",
          body,
          signal,
        });
      } catch (error) {
        forgetIfRejected(error);
        if (error.code === "FACE_VERIFICATION_FAILED") {
          const message = String(error.message || "").toLowerCase();
          throw new Error(
            /not registered|missing.*(face|vector)|chưa có.*(ảnh|khuôn)|chưa đăng ký.*(khuôn|ảnh)/i.test(
              message,
            )
              ? "Sinh viên chưa có ảnh mẫu trên server."
              : "Khuôn mặt không khớp với sinh viên đã chọn.",
            { cause: error },
          );
        }
        if (
          [
            "FACE_SERVICE_ERROR",
            "FACE_SERVICE_TIMEOUT",
            "FACE_SERVICE_UNAVAILABLE",
          ].includes(error.code)
        )
          throw new Error("Face-service đang gặp lỗi. Vui lòng thử lại sau.", {
            cause: error,
          });
        if (["FACE_NOT_DETECTED", "FACE_QUALITY_FAILED"].includes(error.code)) {
          // Sending the same rejected photo again cannot pass; only a retake helps.
          setRetakeOnly(true);
          throw new Error(faceRejectionMessage(error), { cause: error });
        }
        throw error;
      }
      const checkin = unwrap(response, "checkin");
      if (
        checkin.student_id !== student.student_id ||
        checkin.subject_id !== course
      )
        throw new Error(
          "Server chưa trả bản ghi điểm danh. Giữ nguyên mã yêu cầu khi thử lại.",
        );
      try {
        sessionStorage.removeItem(attemptKey);
      } catch {
        /* Server receipt is authoritative. */
      }
      setResult({ checkin, created: response?.created !== false });
      setStep("done");
    });
  }
  function recordManual() {
    task.run(async (signal) => {
      if (!attempt.current)
        attempt.current = {
          student_id: student.student_id,
          subject_id: course,
          checkin_date: date,
          checkin_time: new Date().toTimeString().slice(0, 8),
          uuid: crypto.randomUUID(),
        };
      let response;
      try {
        response = await api.request("/attendance", {
          method: "POST",
          body: attendanceBody(attempt.current),
          signal,
        });
      } catch (error) {
        forgetIfRejected(error);
        throw error;
      }
      const checkin = unwrap(response, "checkin");
      if (
        checkin.student_id !== student.student_id ||
        checkin.subject_id !== course
      )
        throw new Error("Server chưa trả bản ghi điểm danh.");
      setResult({ checkin, created: response?.created !== false });
      setManualConfirmOpen(false);
      setStep("done");
    });
  }
  return (
    <section
      className={"server-workflow" + (step === "camera" ? " camera-step" : "")}
    >
      <Button
        className="server-attendance-back"
        variant="quiet"
        disabled={task.busy}
        onClick={onBack}
      >
        ← Danh sách lớp
      </Button>
      <div className="server-attendance-card">
        <h1 ref={focus} tabIndex={-1}>
          {step === "done"
            ? "Đã ghi nhận điểm danh"
            : step === "camera"
              ? "Chụp ảnh khuôn mặt"
              : "Xác nhận điểm danh"}
        </h1>
        <div className="server-person-context">
          <span className="server-person-avatar" aria-hidden="true">
            {(student.full_name || student.student_id)
              .trim()
              .charAt(0)
              .toUpperCase()}
          </span>
          <div className="server-person-copy">
            <strong>{student.full_name || student.student_id}</strong>
            <span>
              {student.student_id} · {course} ·{" "}
              {date.split("-").reverse().join("/")}
            </span>
          </div>
        </div>
        {step === "camera" ? (
          <>
            <CameraApp
              embedded
              livenessRequired
              onCapture={(image, evidence) => {
                setPhoto(image);
                setLivenessEvidence(evidence);
                setStep("review");
                if (evidence?.is_real) record(image);
              }}
            />
            <Button variant="quiet" onClick={() => setStep("review")}>
              Hủy chụp
            </Button>
          </>
        ) : step === "done" ? (
          <>
            <Badge tone="success">
              {result.created ? " Đã xác nhận" : " Đã xác nhận trước đó"}
            </Badge>
            <dl className="server-details">
              <div>
                <dt>Ngày</dt>
                <dd>{result.checkin.checkin_date || date}</dd>
              </div>
              <div>
                <dt>Giờ ghi nhận</dt>
                <dd>{result.checkin.checkin_time || "—"}</dd>
              </div>
            </dl>
            <div className="ui-actions">
              <Button onClick={onBack}>Điểm danh sinh viên khác</Button>
              <a
                href={`#/app/reports?course=${encodeURIComponent(course)}&date=${date}`}
              >
                Xem lịch sử
              </a>
            </div>
          </>
        ) : (
          <>
            {!manualConfirmOpen && <RequestError error={task.error} />}
            <Button
              className="attendance-action-button"
              variant="secondary"
              icon={Pencil}
              disabled={task.busy}
              onClick={() => {
                task.setError("");
                setManualConfirmOpen(true);
              }}
            >
              Điểm danh thủ công
            </Button>

            {photo && (
              <img
                className="server-photo"
                src={photo}
                alt="Ảnh vừa chụp, đang giữ trên thiết bị"
              />
            )}
            <Button
              className="attendance-action-button"
              variant="secondary"
              icon={Camera}
              disabled={task.busy}
              onClick={() => setStep("camera")}
            >
              {photo
                ? "Chụp lại và kiểm tra liveness"
                : "Chụp ảnh và kiểm tra liveness"}
            </Button>

            {livenessEvidence?.is_real && (
              <p className="ui-hint server-liveness-hint">
                <Info size={18} aria-hidden="true" />
                Ảnh đã qua kiểm tra người thật.
              </p>
            )}
            {diagnostics && livenessEvidence && (
              <details className="portal-camera-tools">
                <summary>Thông tin tích hợp</summary>
                <p>
                  Liveness: {livenessEvidence.result} · Điểm{" "}
                  {livenessEvidence.real_score}. Ảnh đã được gửi tới API đối
                  sánh của Nhóm 1.
                </p>
                <p>
                  API điểm danh quyết định kết quả nhận diện; trình duyệt không
                  tự kết luận đúng hoặc sai.
                </p>
              </details>
            )}
            {task.error && photo && !retakeOnly && (
              <Button
                className="server-retry-button"
                busy={task.busy}
                onClick={() => record()}
              >
                Thử gửi lại cùng ảnh
              </Button>
            )}
            {diagnostics && attempt.current && (
              <p className="ui-hint">Mã yêu cầu: {attempt.current.uuid}</p>
            )}
          </>
        )}
      </div>
      {manualConfirmOpen && (
        <Dialog
          open
          title="Xác nhận điểm danh thủ công"
          description="Bạn sắp ghi nhận điểm danh cho:"
          onClose={() => {
            if (!task.busy) setManualConfirmOpen(false);
          }}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={task.busy}
                onClick={() => setManualConfirmOpen(false)}
              >
                Hủy
              </Button>
              <Button busy={task.busy} data-ui-autofocus onClick={recordManual}>
                Xác nhận điểm danh
              </Button>
            </>
          }
        >
          <dl className="server-details">
            <div>
              <dt>Họ và tên</dt>
              <dd>{student.full_name || student.student_id}</dd>
            </div>
            <div>
              <dt>Mã sinh viên</dt>
              <dd>{student.student_id}</dd>
            </div>
          </dl>
          <p className="ui-hint">
            Điểm danh sẽ được ghi nhận ngay sau khi xác nhận.
          </p>
          <RequestError error={task.error} />
        </Dialog>
      )}
    </section>
  );
}

export { ServerReports } from "./Reports.jsx";
