import { useState } from "react";
import { Button, Dialog, Field, Notice } from "../ui";
import CameraApp from "../App.jsx";
import { FaceCamera } from "../camera";
import { useServer } from "./Session.jsx";
import { useTask } from "./use-task.js";
import { RequestError, ServerConfirm, Unavailable } from "./common.jsx";
import { roleLabel, ROLE_OPTIONS } from "./labels.js";
import { adminUpdateBody } from "./contract.js";
import { ProfilePhoto } from "./ProfilePhoto.jsx";
import {
  adminFaceErrorMessage,
  phoneValue,
  validateEntity,
} from "./validation.js";

// Server chờ Face Service tối đa 30 giây cho mỗi lần trích xuất khuôn mặt.
const FACE_TIMEOUT = 75000;
const GENDERS = ["Nam", "Nữ", "Khác"];
export const adminUrl = (id) => `/admins/${encodeURIComponent(id)}`;

function isoDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value || "");
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value || "";
}

export function AdminEditForm({ row, onSaved, onClose }) {
  const { api, actor, refreshActor } = useServer(),
    task = useTask();
  const self = actor.admin_id === row.admin_id,
    superAdmin = actor.role === "SUPER_ADMIN";
  const [values, setValues] = useState(() => ({
    full_name: row.full_name || "",
    email: row.email || "",
    admin_code: row.admin_code || "",
    phone: row.phone || "",
    date_of_birth: isoDate(row.date_of_birth),
    gender: row.gender || "",
    description: row.description || "",
    role: row.role,
    is_active: row.is_active,
    password: "",
  }));
  const [repeat, setRepeat] = useState(""),
    [invalid, setInvalid] = useState({}),
    [roleChange, setRoleChange] = useState(null);
  const field = (key) => ({
    value: values[key],
    error: invalid[key] || undefined,
    onChange: (event) => {
      setValues({ ...values, [key]: event.target.value });
      if (invalid[key]) setInvalid({ ...invalid, [key]: "" });
    },
  });
  function save(event) {
    event.preventDefault();
    const body = adminUpdateBody(
      { ...row, date_of_birth: isoDate(row.date_of_birth) || null },
      values,
      actor.role,
    );
    if (body.phone) body.phone = phoneValue(body.phone);
    // Chỉ kiểm tra ô đã đổi, để dữ liệu cũ sai định dạng không chặn việc sửa ô khác.
    const errors = validateEntity("admins", body);
    if (values.password !== repeat) errors.repeat = "Hai mật khẩu không khớp.";
    setInvalid(errors);
    if (Object.keys(errors).length) {
      task.setError("Kiểm tra lại các ô được đánh dấu.");
      return;
    }
    if (!Object.keys(body).length) {
      task.setError("Bạn chưa thay đổi thông tin nào.");
      return;
    }
    if (body.role) {
      setRoleChange(body);
      return;
    }
    task.run((signal) => send(body, signal));
  }
  async function send(body, signal) {
    await api.request(adminUrl(row.admin_id), {
      method: "PUT",
      body,
      signal,
    });
    // Đã lưu xong: lỗi khi đọc lại phiên không được báo thành lỗi lưu.
    if (self) await refreshActor().catch(() => {});
    onSaved();
  }
  return (
    <Dialog
      open
      title={self ? "Sửa hồ sơ của tôi" : "Sửa tài khoản"}
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={task.busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="admin-edit" busy={task.busy}>
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <form id="admin-edit" className="portal-form" onSubmit={save}>
        <RequestError error={task.error} />
        <div className="portal-form-grid">
          {/* Server không cho đổi mã tài khoản sau khi tạo. */}
          <Field label="Mã tài khoản" value={row.admin_id} disabled readOnly />
          <Field label="Họ tên" required autoFocus {...field("full_name")} />
        </div>
        <div className="portal-form-grid">
          <Field label="Email" type="email" required {...field("email")} />
          <Field
            label="Mã giảng viên"
            required={!!row.admin_code}
            maxLength={100}
            {...field("admin_code")}
          />
        </div>
        <Field label="Số điện thoại" type="tel" {...field("phone")} />
        <div className="portal-form-grid">
          <Field label="Ngày sinh" type="date" {...field("date_of_birth")} />
          <Field
            label="Giới tính"
            as="select"
            options={[
              { value: "", label: "Chưa cập nhật" },
              ...[
                ...new Set([...GENDERS, ...(row.gender ? [row.gender] : [])]),
              ].map((value) => ({ value, label: value })),
            ]}
            {...field("gender")}
          />
        </div>
        <Field
          label="Mô tả"
          as="textarea"
          rows={3}
          maxLength={2000}
          {...field("description")}
        />
        {superAdmin && (
          <Field
            label="Vai trò"
            as="select"
            hint={
              self
                ? "Đổi vai trò của chính bạn sẽ kết thúc phiên đăng nhập này."
                : undefined
            }
            options={ROLE_OPTIONS}
            {...field("role")}
          />
        )}
        {superAdmin && values.is_active !== undefined && (
          <label className="portal-check">
            <input
              type="checkbox"
              checked={values.is_active}
              onChange={(event) =>
                setValues({ ...values, is_active: event.target.checked })
              }
            />
            Cho phép đăng nhập
          </label>
        )}
        {superAdmin && !self && (
          <div className="portal-form-grid">
            <Field
              label="Đặt mật khẩu mới"
              type="password"
              autoComplete="new-password"
              minLength={6}
              maxLength={128}
              hint="Tối thiểu 6 ký tự. Để trống nếu giữ mật khẩu cũ."
              {...field("password")}
            />
            {values.password && (
              <Field
                label="Nhập lại mật khẩu mới"
                type="password"
                autoComplete="new-password"
                required
                value={repeat}
                error={invalid.repeat || undefined}
                onChange={(event) => setRepeat(event.target.value)}
              />
            )}
          </div>
        )}
      </form>
      {roleChange && (
        <ServerConfirm
          title={`Đổi vai trò của ${row.full_name || row.admin_id}?`}
          description={`${row.email}: ${roleLabel(row.role)} → ${roleLabel(roleChange.role)}. ${roleChange.role === "SUPER_ADMIN" ? "Người này sẽ quản lý được mọi tài khoản và khôi phục dữ liệu." : "Người này sẽ không còn quyền quản lý tài khoản và sao lưu."}`}
          actionLabel="Đổi vai trò"
          onConfirm={(signal) => send(roleChange, signal)}
          onClose={() => setRoleChange(null)}
        />
      )}
    </Dialog>
  );
}

export function AdminFacePanel({ admin, onChanged, showPhoto = true }) {
  const { api } = useServer();
  const [mode, setMode] = useState(""),
    [message, setMessage] = useState("");
  const registered = admin.has_face_embedding;
  if (registered === undefined)
    return (
      <Unavailable title="Khuôn mặt">
        Server đang kết nối chưa hỗ trợ khuôn mặt của tài khoản.
      </Unavailable>
    );
  return (
    <section className="server-section">
      <h2>Khuôn mặt</h2>
      {message && (
        <p role="status" className="server-feedback">
          {message}
        </p>
      )}
      <div className="server-admin-face">
        {showPhoto && (
          <ProfilePhoto
            api={api}
            url={`${adminUrl(admin.admin_id)}/photo`}
            photoPath={admin.photo_path}
            alt={`Ảnh khuôn mặt của ${admin.full_name || admin.admin_id}`}
          />
        )}
        <div>
          <p>
            {registered ? "Đã đăng ký khuôn mặt." : "Chưa đăng ký khuôn mặt."}
          </p>
          <div className="ui-actions">
            <Button
              variant={registered ? "secondary" : "primary"}
              onClick={() => {
                setMessage("");
                setMode("register");
              }}
            >
              {registered ? "Thay khuôn mặt" : "Đăng ký khuôn mặt"}
            </Button>
            {registered && (
              <Button
                onClick={() => {
                  setMessage("");
                  setMode("verify");
                }}
              >
                Xác thực khuôn mặt
              </Button>
            )}
          </div>
        </div>
      </div>
      {mode === "register" && (
        <RegisterFace
          admin={admin}
          onClose={() => setMode("")}
          onSaved={() => {
            setMode("");
            setMessage("Đã đăng ký khuôn mặt.");
            onChanged();
          }}
        />
      )}
      {mode === "verify" && (
        <VerifyFace admin={admin} onClose={() => setMode("")} />
      )}
    </section>
  );
}

/** Chỉ lưu ảnh của lượt vừa qua đủ 3 bước, không nhận ảnh chọn từ máy. Server không tự kiểm tra người thật. */
function RegisterFace({ admin, onSaved, onClose }) {
  const { api } = useServer(),
    task = useTask();
  // scan = { preview, frame }: ảnh xem trước (lật gương) và khung hình gốc gửi server.
  const [scan, setScan] = useState(null);
  const save = () =>
    task.run(async (signal) => {
      const body = new FormData();
      body.set("photo", scan.frame, "face.jpg");
      try {
        await api.request(`${adminUrl(admin.admin_id)}/face`, {
          method: "POST",
          body,
          signal,
          timeout: FACE_TIMEOUT,
        });
      } catch (failure) {
        if (signal.aborted) throw failure;
        throw new Error(adminFaceErrorMessage(failure), { cause: failure });
      }
      onSaved();
    });
  return (
    <Dialog
      open
      title={admin.has_face_embedding ? "Thay khuôn mặt" : "Đăng ký khuôn mặt"}
      description={admin.full_name || admin.admin_id}
      className="server-student-edit-dialog"
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        scan && (
          <>
            <Button
              variant="secondary"
              disabled={task.busy}
              onClick={() => {
                task.setError("");
                setScan(null);
              }}
            >
              Quét lại
            </Button>
            <Button busy={task.busy} onClick={save}>
              Lưu khuôn mặt
            </Button>
          </>
        )
      }
    >
      {scan ? (
        <div className="portal-form">
          <RequestError error={task.error} />
          <img
            className="server-photo"
            src={scan.preview}
            alt="Ảnh khuôn mặt vừa quét"
          />
        </div>
      ) : (
        <div className="server-face-scan">
          <p className="ui-hint">Chủ tài khoản phải trực tiếp quét mặt.</p>
          <CameraApp
            embedded
            livenessRequired
            autoCapture
            onCapture={(preview, _evidence, { frame }) =>
              setScan({ preview, frame })
            }
          />
        </div>
      )}
    </Dialog>
  );
}

function VerifyFace({ admin, onClose }) {
  const { api } = useServer(),
    task = useTask();
  const [result, setResult] = useState(null);
  const verify = ({ blob }) =>
    task.run(async (signal) => {
      const body = new FormData();
      body.set("image", blob, "face.jpg");
      try {
        const data = await api.request(
          `${adminUrl(admin.admin_id)}/face/verify`,
          { method: "POST", body, signal, timeout: FACE_TIMEOUT },
        );
        setResult({ matched: data.matched === true, ...data });
      } catch (error) {
        if (signal.aborted) throw error;
        setResult({
          matched: false,
          failed: error.code !== "FACE_VERIFICATION_FAILED",
          message: adminFaceErrorMessage(error),
          ...error.details,
        });
      }
    });
  return (
    <Dialog
      open
      title="Xác thực khuôn mặt"
      description={admin.full_name || admin.admin_id}
      className="server-student-edit-dialog"
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        result && (
          <>
            <Button variant="secondary" onClick={() => setResult(null)}>
              Thử lại
            </Button>
            <Button onClick={onClose}>Đóng</Button>
          </>
        )
      }
    >
      {task.busy ? (
        <p role="status">Đang so khớp khuôn mặt…</p>
      ) : result ? (
        <Notice
          tone={result.matched ? "success" : "danger"}
          title={
            result.matched
              ? "Khuôn mặt khớp"
              : result.failed
                ? "Chưa xác thực được"
                : "Khuôn mặt không khớp"
          }
        >
          {result.failed && result.message}
          {!result.failed &&
            Number.isFinite(result.score) &&
            Number.isFinite(result.threshold) &&
            `Độ giống ${result.score.toFixed(2)}, cần từ ${result.threshold.toFixed(2)}.`}
        </Notice>
      ) : (
        <FaceCamera
          autoStart
          onCapture={verify}
          onCancel={onClose}
          confirmLabel="Xác thực ảnh này"
        />
      )}
    </Dialog>
  );
}
