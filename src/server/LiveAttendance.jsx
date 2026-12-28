import { useRef, useState } from "react";
import { Button, EmptyState, Notice } from "../ui";
import CameraApp from "../App.jsx";
import { useServer } from "./Session.jsx";
import { useStepFocus } from "./hooks.js";
import { identifyInClass, liveNextStep, liveOutcomeText } from "./live-attendance.js";

/**
 * Điểm danh trực tiếp: bật camera một lần, từng người qua đủ 3 bước rồi được
 * nhận diện trong lớp. recorded: Map student_id → giờ server đã ghi nhận hôm nay.
 */
export function LiveAttendance({ course, date, subjectName, roster, recorded, onBack }) {
  const { api } = useServer();
  const [latest, setLatest] = useState(null),
    [log, setLog] = useState([]);
  const known = useRef(new Map(recorded));
  // Server báo ảnh giả liên tiếp: lần thứ hai gợi ý điểm danh thủ công, không tự bỏ qua lỗi.
  const spoofs = useRef(0);
  const focus = useStepFocus("live");

  // frame: khung hình gốc của lượt vừa qua 3 bước, không phải ảnh xem trước đã lật gương.
  async function identify(_preview, _evidence, { frame, signal }) {
    let outcome;
    try {
      outcome = await identifyInClass({
        api,
        subjectId: course,
        image: frame,
        signal,
        roster,
      });
    } catch (error) {
      // Đã tắt camera hoặc đóng màn: bỏ lượt này, không báo lỗi.
      if (signal.aborted) return null;
      outcome = {
        kind: "error",
        message: error.message || "Không gửi được ảnh vừa chụp.",
      };
    }
    spoofs.current = outcome.kind === "spoof" ? spoofs.current + 1 : 0;
    outcome = { ...outcome, spoofCount: spoofs.current };
    const id = outcome.student?.student_id;
    // Một người chỉ có một lượt: lần sau trong cùng buổi luôn là "đã điểm danh".
    if (outcome.kind === "recorded" && known.current.has(id))
      outcome = { ...outcome, kind: "already", time: known.current.get(id) };
    if (outcome.kind === "recorded") {
      known.current.set(id, outcome.time);
      setLog((rows) => [{ ...outcome.student, time: outcome.time }, ...rows]);
    }
    setLatest(outcome);
    // Camera: dừng hẳn (lớp chưa sẵn sàng, mất quyền), giữ camera chờ bấm "Quét tiếp" (server lỗi), hoặc sang người tiếp theo.
    return liveNextStep(outcome);
  }

  const text = latest && liveOutcomeText(latest, latest);
  return (
    <section className="server-workflow camera-step live-attendance">
      <Button className="server-attendance-back" variant="quiet" onClick={onBack}>
        ← Danh sách lớp
      </Button>
      <div className="server-attendance-card">
        <h1 ref={focus} tabIndex={-1}>
          Điểm danh trực tiếp
        </h1>
        <div className="live-attendance-body">
          <div className="live-attendance-info">
            <div className="server-person-context">
              <div className="server-person-copy">
                <strong>{subjectName || course}</strong>
                <span>
                  {course} · {date.split("-").reverse().join("/")} ·{" "}
                  {known.current.size}/{roster.length} đã ghi nhận
                </span>
              </div>
            </div>
          </div>
          <div className="live-attendance-camera">
            <CameraApp
              embedded
              livenessRequired
              continuous
              checkingLabel="Đang nhận diện…"
              onCapture={identify}
            />
          </div>
          <div className="live-attendance-result">
            {text && (
              <Notice tone={text.tone} title={text.title}>
                {text.text}
              </Notice>
            )}
          </div>
          <div className="live-attendance-list">
            <h2 className="live-attendance-heading">
              Vừa ghi nhận ({log.length})
            </h2>
            {log.length ? (
              <ol
                className="live-attendance-log"
                aria-label="Sinh viên vừa ghi nhận"
              >
                {log.map((row) => (
                  <li key={row.student_id}>
                    <span>
                      <strong>{row.full_name || row.student_id}</strong>
                      <small>MSSV: {row.student_id}</small>
                    </span>
                    <time>{row.time}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Chưa có ai được ghi nhận trong lượt này" />
            )}
            <Button variant="secondary" onClick={onBack}>
              Kết thúc điểm danh
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
