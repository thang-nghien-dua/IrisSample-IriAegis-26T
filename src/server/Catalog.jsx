<<<<<<< HEAD
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  SearchField,
} from "../ui";
import { Edit2, Mail, Phone, Plus, Trash2, UserCircle } from "../ui/icons";
import { FaceCamera } from "../camera";
import { useTask } from "./use-task.js";
import { useServer } from "./Session.jsx";
import { queryString, unwrap } from "./client.js";
import { useResource } from "./hooks.js";
import {
  Pager,
  RequestError,
  ResourceState,
  ServerConfirm,
  Unavailable,
} from "./common.jsx";
import { ImportJob } from "./Jobs.jsx";
import { entityBody, legacySource, sortValue } from "./contract.js";
import { SubjectPicker } from "./SubjectPicker.jsx";
import {
  normalizeTimeSlot,
  phoneValue,
  photoErrorMessage,
  TIME_SLOT_EXAMPLE,
  validateEntity,
} from "./validation.js";
=======
import { useEffect, useState } from 'react'
import { Badge, Button, DataTable, Dialog, EmptyState, Field, Notice, PageHeader, SearchField } from '../ui'
import { Edit2, Mail, Phone, Plus, Trash2, UserCircle } from '../ui/icons'
import { FaceCamera } from '../camera'
import { useTask } from './use-task.js'
import { useServer } from './Session.jsx'
import { queryString, unwrap } from './client.js'
import { useResource } from './hooks.js'
import { Pager, RequestError, ResourceState, ServerConfirm, Unavailable } from './common.jsx'
import { ImportJob } from './Jobs.jsx'
import { entityBody, legacySource, sortValue } from './contract.js'
import { SubjectPicker } from './SubjectPicker.jsx'
import { normalizeTimeSlot, phoneValue, TIME_SLOT_EXAMPLE, validateEntity } from './validation.js'
>>>>>>> origin/HuyHoang

export const entities = {
  courses: {
    path: "/subjects",
    key: "subject_id",
    name: "subject_name",
    label: "Môn học",
    single: "môn học",
    detail: "subject",
  },
  students: {
    path: "/students",
    key: "student_id",
    name: "full_name",
    label: "Sinh viên",
    single: "sinh viên",
    detail: "student",
  },
  admins: {
    path: "/admins",
    key: "admin_id",
    name: "full_name",
    label: "Quản trị viên",
    single: "quản trị viên",
    detail: "admin",
  },
};
const fields = {
  students: [
    ["student_id", "Mã sinh viên", "text", true],
    ["full_name", "Họ tên", "text", true],
    ["email", "Email", "email"],
    ["phone", "Số điện thoại", "tel"],
    ["checkin_password", "Mật khẩu điểm danh mới", "password"],
  ],
  courses: [
    ["subject_id", "Mã môn học", "text", true],
    ["subject_name", "Tên môn học", "text", true],
    ["time_slot", "Lịch học", "text"],
    ["instructor_id", "Mã giảng viên phụ trách", "text"],
    ["subject_status", "Trạng thái môn", "text"],
    ["semester_start_date", "Bắt đầu học kỳ", "date"],
    ["semester_end_date", "Kết thúc học kỳ", "date"],
  ],
  admins: [
    ["full_name", "Họ tên", "text", true],
    ["email", "Email", "email", true],
    ["admin_id", "Mã tài khoản (tùy chọn)", "text"],
    ["admin_code", "Mã giảng viên", "text", legacySource],
    ["phone", "Số điện thoại", "tel"],
    ["password", "Mật khẩu ban đầu", "password", true],
  ],
};
function dateInputValue(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}
function dateApiValue(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}
function StudentPhotoImage({ api, studentId, photoPath, alt, className }) {
  const [attempt, setAttempt] = useState(0),
    [image, setImage] = useState({ src: "", error: "" });
  useEffect(() => {
    if (!photoPath) {
      setImage({ src: "", error: "" });
      return;
    }
    const controller = new AbortController();
    let active = true,
      objectUrl = "";
    setImage({ src: "", error: "" });
    api
      .request(`/students/${encodeURIComponent(studentId)}/photo`, {
        signal: controller.signal,
        blob: true,
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setImage({ src: objectUrl, error: "" });
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((error) => {
        if (active && error.name !== "AbortError")
          setImage({
            src: "",
            error: error.message,
            missing: error.status === 404,
          });
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, attempt, photoPath, studentId]);
  if (!photoPath) return null;
  // Server Nhóm 1 chưa có GET /students/{id}/photo nên thử lại cũng không được.
  if (image.missing)
    return (
      <span className="server-photo-loading" role="status">
        Server chưa cho xem ảnh đã lưu.
      </span>
    );
  if (image.error)
    return (
      <div className="server-photo-load-error" role="alert">
        <span>{image.error}</span>
        <Button
          variant="quiet"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Thử lại
        </Button>
      </div>
    );
  if (!image.src)
    return (
      <span className="server-photo-loading" role="status">
        Đang tải ảnh…
      </span>
    );
  return <img className={className} src={image.src} alt={alt} />;
}
function StudentPhotoField({
  api,
  file,
  onChange,
  error,
  onError,
  studentId,
  photoPath,
}) {
  const existingPhoto = Boolean(photoPath);
  const [capturing, setCapturing] = useState(false),
    [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const errorRef = useRef(null);
  useEffect(() => {
    if (error && !capturing) {
      errorRef.current?.focus({ preventScroll: true });
      errorRef.current?.scrollIntoView({ block: "center" });
    }
  }, [error, capturing]);
  if (capturing)
    return (
      <FaceCamera
        autoStart
        onCapture={({ blob }) => {
          onChange(blob);
          setCapturing(false);
        }}
        onCancel={() => setCapturing(false)}
      />
    );
  return (
    <div className="portal-form server-student-photo-field">
      <h3>Ảnh khuôn mặt</h3>
      {error && (
        <div ref={errorRef} tabIndex={-1}>
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {!preview && (
        <div className="server-student-photo-current">
          {existingPhoto ? (
            <StudentPhotoImage
              api={api}
              studentId={studentId}
              photoPath={photoPath}
              alt={`Ảnh khuôn mặt của ${studentId}`}
              className="server-student-photo-image"
            />
          ) : (
            <span className="server-student-photo-placeholder">
              <UserCircle size={48} />
            </span>
          )}
          <span>{existingPhoto ? "Ảnh hiện tại" : "Chưa có ảnh"}</span>
        </div>
      )}
      {preview && (
        <img
          className="server-photo"
          src={preview}
          alt="Ảnh khuôn mặt xem trước"
        />
      )}
      <div
        className={`ui-actions${existingPhoto ? " server-student-photo-controls" : ""}`}
      >
        <Button
          type="button"
          variant="secondary"
          onClick={() => setCapturing(true)}
        >
          {file ? "Chụp lại" : "Chụp ảnh"}
        </Button>
        {file && (
          <Button type="button" variant="quiet" onClick={() => onChange(null)}>
            Bỏ ảnh
          </Button>
        )}
      </div>
      <Field
        label="Hoặc chọn ảnh JPEG / PNG"
        type="file"
        accept="image/jpeg,image/png"
        onChange={(e) => {
          const next = e.target.files?.[0];
          if (!next) return;
          if (
            !["image/jpeg", "image/png"].includes(next.type) ||
            next.size > 5 * 1024 * 1024
          ) {
            onError("Chọn ảnh JPEG/PNG tối đa 5 MB.");
            return;
          }
          onChange(next);
        }}
      />
      {existingPhoto && (
        <p className="ui-hint">Chọn ảnh mới nếu muốn thay ảnh cũ.</p>
      )}
    </div>
  );
}
export function ServerEntityForm({ entity, row, subjectId, onSaved, onClose }) {
  const { api, actor } = useServer(),
    task = useTask(),
    config = entities[entity];
  const [values, setValues] = useState(() => ({
    ...Object.fromEntries(
      fields[entity].map(([key]) => [
        key,
        key.includes("password")
          ? ""
          : row?.[key] || (key === "subject_status" ? "ASSIGNED" : ""),
      ]),
    ),
    subject_id: subjectId || "",
    role: "ADMIN",
  }));
  const [repeat, setRepeat] = useState(""),
    [photo, setPhoto] = useState(null),
    [invalid, setInvalid] = useState({});
  const [photoError, setPhotoError] = useState("");
  const editing = !!row;
  async function save(event) {
    event.preventDefault();
    const errors = validateEntity(entity, values);
    setInvalid(errors);
    if (Object.keys(errors).length) {
      task.setError("Kiểm tra lại các ô được đánh dấu.");
      requestAnimationFrame(() =>
        event.target.querySelector('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
<<<<<<< HEAD
    task.run(async (signal) => {
      if (entity === "admins" && values.password !== repeat)
        throw new Error("Hai mật khẩu không khớp.");
      if (
        entity === "students" &&
        !editing &&
        actor.role !== "SUPER_ADMIN" &&
        !subjectId &&
        !values.subject_id
      )
        throw new Error("Chọn môn học để ghi danh sinh viên.");
      const body = entityBody(
        entity,
        {
          ...values,
          ...(values.phone ? { phone: phoneValue(values.phone) } : {}),
          ...(values.time_slot
            ? { time_slot: normalizeTimeSlot(values.time_slot).value }
            : {}),
        },
        { editing, role: actor.role, subjectId, repeat },
      );
      setPhotoError("");
      const url =
        entity === "admins"
          ? "/auth/register"
          : `${config.path}${editing ? `/${encodeURIComponent(row[config.key])}` : ""}`;
      const withPhoto = entity === "students" && photo;
      let form;
      if (withPhoto) {
        form = new FormData();
        // PUT multipart của server Nhóm 1 chỉ đổi ảnh và bỏ qua các ô chữ, nên khi sửa chỉ gửi ảnh ở đây.
        if (!editing)
          Object.entries(body).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "")
              form.set(key, value);
          });
        form.set(
          "photo",
          photo,
          photo.type === "image/png" ? "face.png" : "face.jpg",
        );
=======
    task.run(async signal => {
      if (entity === 'admins' && values.password !== repeat) throw new Error('Hai mật khẩu không khớp.')
      if (entity === 'students' && !editing && actor.role !== 'SUPER_ADMIN' && !subjectId && !values.subject_id) throw new Error('Chọn môn học để ghi danh sinh viên.')
      const body = entityBody(entity, { ...values, ...(values.phone ? { phone: phoneValue(values.phone) } : {}), ...(values.time_slot ? { time_slot: normalizeTimeSlot(values.time_slot).value } : {}) }, { editing, role: actor.role, subjectId, repeat })
      let payload = body
      if (entity === 'students' && photo) {
        payload = new FormData()
        Object.entries(body).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') payload.set(key, value) })
        payload.set('photo', photo, photo.type === 'image/png' ? 'face.png' : 'face.jpg')
>>>>>>> origin/HuyHoang
      }
      const send = (payload) =>
        api.request(url, {
          method: editing ? "PUT" : "POST",
          body: payload,
          signal,
        });
      let result;
      if (withPhoto) {
        // Gửi ảnh trước: ảnh bị từ chối thì chưa có thông tin nào bị đổi.
        try {
          result = await send(form);
        } catch (error) {
          const message = photoErrorMessage(error);
          if (!message) throw error;
          setPhotoError(message);
          return;
        }
      }
      if (!withPhoto || editing) {
        try {
          result = await send(body);
        } catch (error) {
          if (!withPhoto) throw error;
          setPhoto(null);
          throw new Error(
            `Đã lưu ảnh mới nhưng chưa lưu được thông tin: ${error.message}`,
            { cause: error },
          );
        }
      }
      onSaved(result, body);
    });
  }
<<<<<<< HEAD
  const title =
    entity === "students" && editing
      ? "Cập nhật thông tin"
      : `${editing ? "Sửa" : "Thêm"} ${config.single}`;
  const saveLabel =
    entity === "students" && editing ? "Lưu thay đổi" : `Lưu ${config.single}`;
  return (
    <Dialog
      open
      title={title}
      className={entity === "students" ? "server-student-edit-dialog" : ""}
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={task.busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="server-entity" busy={task.busy}>
            {saveLabel}
          </Button>
        </>
      }
    >
      {entity === "students" && !editing && !subjectId && (
        <SubjectPicker
          label="Môn ghi danh"
          required={actor.role !== "SUPER_ADMIN"}
          value={values.subject_id}
          onChange={(subject_id) => setValues({ ...values, subject_id })}
        />
      )}
      <form id="server-entity" className="portal-form" onSubmit={save}>
        <RequestError error={task.error} />
        {fields[entity]
          .filter(
            ([key]) =>
              !(
                entity === "courses" &&
                key === "instructor_id" &&
                actor.role !== "SUPER_ADMIN"
              ) &&
              !(editing && key === "checkin_password") &&
              !(legacySource && key === "admin_id"),
          )
          .map(([key, label, type, required], index) => (
            <Field
              key={key}
              label={label}
              type={type}
              required={required}
              disabled={editing && key === config.key}
              autoFocus={index === 0}
              autoComplete={type === "password" ? "new-password" : undefined}
              minLength={
                type === "password" && entity === "admins" ? 6 : undefined
              }
              min={
                key === "semester_end_date"
                  ? dateInputValue(values.semester_start_date)
                  : undefined
              }
              value={
                type === "date" ? dateInputValue(values[key]) : values[key]
              }
              onChange={(event) => {
                setValues({
                  ...values,
                  [key]:
                    type === "date"
                      ? dateApiValue(event.target.value)
                      : event.target.value,
                });
                if (invalid[key]) setInvalid({ ...invalid, [key]: "" });
              }}
              error={invalid[key] || undefined}
              hint={
                key.startsWith("semester_")
                  ? "DD/MM/YYYY, ví dụ 01/09/2026"
                  : key === "time_slot"
                    ? `Ví dụ: ${TIME_SLOT_EXAMPLE}. Báo cáo tổng hợp học kỳ dùng lịch này để tính số buổi.`
                    : key === "admin_id"
                      ? "Để trống để server tự sinh mã."
                      : key === "subject_status"
                        ? "Mặc định ASSIGNED; dùng giá trị trạng thái được nhóm server thống nhất."
                        : undefined
              }
            />
          ))}
        {entity === "admins" && !legacySource && (
          <Field
            label="Vai trò"
            as="select"
            value={values.role}
            onChange={(e) => setValues({ ...values, role: e.target.value })}
            options={[
              { value: "ADMIN", label: "Giảng viên / Admin" },
              { value: "SUPER_ADMIN", label: "Super Admin" },
            ]}
          />
        )}
        {entity === "admins" && (
          <Field
            label="Nhập lại mật khẩu"
            type="password"
            autoComplete="new-password"
            required
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
        )}
      </form>
      {entity === "students" && (
        <StudentPhotoField
          api={api}
          file={photo}
          onChange={(next) => {
            setPhoto(next);
            setPhotoError("");
          }}
          error={photoError}
          onError={setPhotoError}
          studentId={row?.student_id}
          photoPath={row?.photo_path}
        />
      )}
    </Dialog>
  );
=======
  const title = entity === 'students' && editing ? 'Cập nhật thông tin' : `${editing ? 'Sửa' : 'Thêm'} ${config.single}`
  const saveLabel = entity === 'students' && editing ? 'Lưu thay đổi' : `Lưu ${config.single}`
  return <Dialog open title={title} className={entity === 'students' ? 'server-student-edit-dialog' : ''} onClose={() => { if (!task.busy) onClose() }} footer={<><Button variant="secondary" disabled={task.busy} onClick={onClose}>Hủy</Button><Button type="submit" form="server-entity" busy={task.busy}>{saveLabel}</Button></>}>
    {entity === 'students' && !editing && !subjectId && <SubjectPicker label="Môn ghi danh" required={actor.role !== 'SUPER_ADMIN'} value={values.subject_id} onChange={subject_id => setValues({ ...values, subject_id })} />}
    <form id="server-entity" className="portal-form" onSubmit={save}>
      <RequestError error={task.error} />
      {fields[entity].filter(([key]) => !(entity === 'courses' && key === 'instructor_id' && actor.role !== 'SUPER_ADMIN') && !(editing && key === 'checkin_password') && !(legacySource && key === 'admin_id')).map(([key, label, type, required], index) => <Field key={key} label={label} type={type} required={required} disabled={editing && key === config.key} autoFocus={index === 0} autoComplete={type === 'password' ? 'new-password' : undefined} minLength={type === 'password' && entity === 'admins' ? 6 : undefined} min={key === 'semester_end_date' ? dateInputValue(values.semester_start_date) : undefined} value={type === 'date' ? dateInputValue(values[key]) : values[key]} onChange={event => { setValues({ ...values, [key]: type === 'date' ? dateApiValue(event.target.value) : event.target.value }); if (invalid[key]) setInvalid({ ...invalid, [key]: '' }) }} error={invalid[key] || undefined} hint={key.startsWith('semester_') ? 'DD/MM/YYYY, ví dụ 01/09/2026' : key === 'time_slot' ? `Ví dụ: ${TIME_SLOT_EXAMPLE}. Báo cáo tổng hợp học kỳ dùng lịch này để tính số buổi.` : key === 'admin_id' ? 'Để trống để server tự sinh mã.' : key === 'subject_status' ? 'Mặc định ASSIGNED; dùng giá trị trạng thái được nhóm server thống nhất.' : undefined} />)}
      {entity === 'admins' && !legacySource && <Field label="Vai trò" as="select" value={values.role} onChange={e => setValues({ ...values, role: e.target.value })} options={[{ value: 'ADMIN', label: 'Giảng viên / Admin' }, { value: 'SUPER_ADMIN', label: 'Super Admin' }]} />}
      {entity === 'admins' && <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" required value={repeat} onChange={e => setRepeat(e.target.value)} />}
    </form>
    {entity === 'students' && <StudentPhotoField api={api} file={photo} onChange={setPhoto} onError={task.setError} studentId={row?.student_id} photoPath={row?.photo_path} />}
  </Dialog>
>>>>>>> origin/HuyHoang
}

export function ServerCatalog({ entity, params }) {
  const config = entities[entity],
    { api, actor } = useServer();
  const [query, setQuery] = useState(params.get("q") || ""),
    [search, setSearch] = useState(params.get("q") || ""),
    [offset, setOffset] = useState(Number(params.get("offset")) || 0);
  const [sort, setSort] = useState(params.get("sort") || ""),
    [status, setStatus] = useState(params.get("status") || ""),
    [instructor, setInstructor] = useState(params.get("instructor_id") || ""),
    [role, setRole] = useState(params.get("role") || "");
  const [form, setForm] = useState(null),
    [removing, setRemoving] = useState(null),
    [importing, setImporting] = useState(false),
    [message, setMessage] = useState("");
  const filters = {
    sort,
    ...(entity === "courses"
      ? { ...(legacySource ? {} : { status }), instructor_id: instructor }
      : entity === "admins"
        ? { role }
        : {}),
  };
  const resource = useResource(
    config.path +
      queryString({
        q: search,
        limit: 25,
        offset,
        ...filters,
        sort: sortValue(sort),
      }),
  );
  const returnPath = `#/app/${entity}${queryString({ q: search, offset, ...filters })}`;
  const remember = (q, next) => {
    setSearch(q);
    setOffset(next);
    window.history.replaceState(
      null,
      "",
      `#/app/${entity}${queryString({ q, offset: next, ...filters })}`,
    );
  };
  const mayCreate = entity !== "admins" || actor.role === "SUPER_ADMIN";
  const sortKeys =
    entity === "courses"
      ? [
          ["subject_id", "Mã môn"],
          ["subject_name", "Tên môn"],
          ["updated_at", "Ngày cập nhật"],
        ]
      : [
          [config.key, "Mã"],
          ["full_name", "Họ tên"],
          ["updated_at", "Ngày cập nhật"],
        ];
  return (
    <>
      <PageHeader
        title={config.label}
        actions={
          mayCreate && (
            <>
              <Button variant="secondary" onClick={() => setImporting(true)}>
                Nhập CSV
              </Button>
              <Button icon={Plus} onClick={() => setForm({})}>
                Thêm {config.single}
              </Button>
            </>
          )
        }
      />
      {message && (
        <p role="status" className="server-feedback">
          {message}
        </p>
      )}
      <form
        className="server-search"
        onSubmit={(event) => {
          event.preventDefault();
          remember(query, 0);
        }}
      >
        <SearchField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Tìm mã hoặc tên ${config.single}…`}
        />
        <Button variant="secondary" type="submit">
          Tìm kiếm
        </Button>
      </form>
      <details className="server-filters">
        <summary>Lọc và sắp xếp</summary>
        <div className="portal-form">
          <Field
            label="Sắp xếp"
            as="select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setOffset(0);
            }}
            options={[
              { value: "", label: "Mặc định của server" },
              ...sortKeys.flatMap(([value, label]) => [
                { value, label: `${label} tăng dần` },
                { value: `-${value}`, label: `${label} giảm dần` },
              ]),
            ]}
          />
          {entity === "courses" && (
            <>
              {!legacySource && (
                <Field
                  label="Trạng thái môn"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setOffset(0);
                  }}
                />
              )}
              <Field
                label="Mã giảng viên phụ trách"
                value={instructor}
                onChange={(e) => {
                  setInstructor(e.target.value);
                  setOffset(0);
                }}
              />
            </>
          )}
          {entity === "admins" && actor.role === "SUPER_ADMIN" && (
            <Field
              label="Lọc vai trò"
              as="select"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setOffset(0);
              }}
              options={[
                { value: "", label: "Tất cả vai trò" },
                { value: "ADMIN", label: "Giảng viên / Admin" },
                { value: "SUPER_ADMIN", label: "Super Admin" },
              ]}
            />
          )}
        </div>
      </details>
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <DataTable
              variant="server-directory"
              caption={config.label}
              rowKey={config.key}
              rows={data.items || []}
              columns={[
                {
                  key: config.name,
                  label: entity === "courses" ? "Môn học" : "Họ tên",
                  render: (row) => (
                    <span>
                      <a
                        href={`#/app/${entity}/${encodeURIComponent(row[config.key])}?return=${encodeURIComponent(returnPath)}`}
                      >
                        {row[config.name] || row[config.key]}
                      </a>
                      <small className="portal-block-muted">
                        {row[config.key]}
                      </small>
                    </span>
                  ),
                },
                {
                  key: entity === "courses" ? "time_slot" : "email",
                  label: entity === "courses" ? "Lịch học" : "Email",
                  render: (row) =>
                    entity === "courses" ? (
                      <span>
                        {row.time_slot || "Chưa cập nhật"}
                        <small className="portal-block-muted">
                          {row.semester_start_date || row.semester_end_date
                            ? `${row.semester_start_date || "—"} — ${row.semester_end_date || "—"}`
                            : "Chưa có thời gian học kỳ"}
                        </small>
                      </span>
                    ) : (
                      row.email
                    ),
                },
                ...(entity === "admins"
                  ? [
                      {
                        key: "role",
                        label: "Vai trò",
                        render: (row) => (
                          <Badge>
                            {row.role === "SUPER_ADMIN"
                              ? "Super Admin"
                              : "Giảng viên"}
                          </Badge>
                        ),
                      },
                    ]
                  : [
                      {
                        key: "actions",
                        label: "Thao tác",
                        render: (row) => (
                          <div className="ui-actions">
                            <Button
                              variant="quiet"
                              icon={Edit2}
                              aria-label={`Sửa ${row[config.key]}`}
                              onClick={() => setForm(row)}
                            >
                              Sửa
                            </Button>
                            <Button
                              variant="quiet"
                              icon={Trash2}
                              aria-label={`Xóa ${row[config.key]}`}
                              onClick={() => setRemoving(row)}
                            >
                              Xóa
                            </Button>
                          </div>
                        ),
                      },
                    ]),
              ]}
              empty={
                <EmptyState
                  title={
                    search
                      ? "Không tìm thấy kết quả"
                      : `Chưa có ${config.single}`
                  }
                  action={
                    (mayCreate || search) && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          search ? (setQuery(""), remember("", 0)) : setForm({})
                        }
                      >
                        {search ? "Xóa tìm kiếm" : `Thêm ${config.single}`}
                      </Button>
                    )
                  }
                />
              }
            />
            <Pager
              total={data.total}
              offset={offset}
              onChange={(value) => remember(search, value)}
            />
          </>
        )}
      </ResourceState>
      {form && (
        <ServerEntityForm
          entity={entity}
          row={form[config.key] ? form : null}
          onClose={() => setForm(null)}
          onSaved={(_, submitted) => {
            const createdStudent = entity === "students" && !form[config.key];
            setForm(null);
            setMessage(
              createdStudent
                ? submitted.subject_id
                  ? "Đã tạo sinh viên và ghi danh vào môn."
                  : "Đã tạo hồ sơ sinh viên. Vui lòng ghi danh vào môn học để sinh viên hiển thị trong danh sách giảng viên."
                : "Đã lưu lên server.",
            );
            resource.reload();
          }}
        />
      )}
      {removing && (
        <ServerConfirm
          title={`Xóa ${removing[config.name]}?`}
          description="Bản ghi sẽ được xóa mềm trên server. Thao tác này khác với bỏ sinh viên khỏi một môn học."
          onClose={() => setRemoving(null)}
          onConfirm={async (signal) => {
            await api.request(
              `${config.path}/${encodeURIComponent(removing[config.key])}`,
              { method: "DELETE", signal },
            );
            setMessage("Đã xóa bản ghi.");
            resource.reload();
          }}
        />
      )}
      {importing && (
        <ImportJob
          type={
            entity === "courses"
              ? "subjects"
              : entity === "admins"
                ? "admin"
                : "students"
          }
          onClose={() => {
            setImporting(false);
            resource.reload();
          }}
        />
      )}
    </>
  );
}

export function ServerDetail({ entity, id, params }) {
  const config = entities[entity],
    { actor, api } = useServer();
  const forbidden =
    entity === "admins" &&
    actor.role !== "SUPER_ADMIN" &&
    actor.admin_id !== id;
  const resource = useResource(
    forbidden ? null : `${config.path}/${encodeURIComponent(id)}`,
  );
  const [editing, setEditing] = useState(false);
  const back = params.get("return")?.startsWith(`#/app/${entity}`)
    ? params.get("return")
    : `#/app/${entity}`;
  if (forbidden)
    return (
      <Unavailable title="Không có quyền">
        Bạn không có quyền xem hồ sơ quản trị viên này.
      </Unavailable>
    );
  return (
    <div className="server-detail-page">
      <a className="server-back" href={back}>
        ← {config.label}
      </a>
      <ResourceState resource={resource}>
        {(data) => {
          const row = unwrap(data, config.detail);
          return (
            <div
              className={`server-detail-card${entity === "students" ? " server-student-detail-card" : ""}`}
            >
              {entity === "students" ? (
                <>
                  <PageHeader title="Thông tin sinh viên" />
                  <div className="server-student-profile">
                    <div
                      className={`server-student-profile-photo${row.photo_path ? " has-photo" : ""}`}
                    >
                      {row.photo_path ? (
                        <StudentPhotoImage
                          api={api}
                          studentId={row.student_id || id}
                          photoPath={row.photo_path}
                          alt={`Ảnh khuôn mặt của ${row.full_name || row.student_id || id}`}
                          className="server-student-profile-image"
                        />
                      ) : (
                        <>
                          <UserCircle size={64} />
                          <span>Chưa có ảnh</span>
                        </>
                      )}
                    </div>
                    <dl className="server-student-profile-details">
                      {[
                        ["MSSV", row.student_id || id],
                        ["Họ tên", row.full_name || "Chưa cập nhật"],
                        ["Email", row.email || "Chưa cập nhật"],
                        ["Điện thoại", row.phone || "Chưa cập nhật"],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}:</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </>
              ) : (
                <>
                  <PageHeader
                    title={row[config.name] || id}
                    description={id}
                    actions={
                      entity === "courses" && (
                        <Button
                          icon={Edit2}
                          variant="secondary"
                          onClick={() => setEditing(true)}
                        >
                          Sửa thông tin
                        </Button>
                      )
                    }
                  />
                  <dl className="server-details">
                    {(entity === "courses"
                      ? [
                          ["time_slot", "Lịch học"],
                          ["subject_status", "Trạng thái"],
                          ["instructor_id", "Giảng viên"],
                          ["semester_start_date", "Bắt đầu học kỳ"],
                          ["semester_end_date", "Kết thúc học kỳ"],
                        ]
                      : [
                          ["email", "Email"],
                          ["phone", "Điện thoại"],
                          ["admin_code", "Mã giảng viên"],
                          ["role", "Vai trò"],
                          ["date_of_birth", "Ngày sinh"],
                          ["gender", "Giới tính"],
                          ["description", "Mô tả"],
                        ]
                    ).map(([key, label]) => (
                      <div key={key}>
                        <dt>
                          {key === "email" ? (
                            <Mail size={20} />
                          ) : key === "phone" ? (
                            <Phone size={20} />
                          ) : null}
                          {label}
                        </dt>
                        <dd>{row[key] || "Chưa cập nhật"}</dd>
                      </div>
                    ))}
                  </dl>
                  {entity === "courses" && <SubjectStudents id={id} />}
                  {entity === "admins" && (
                    <Unavailable title="Cập nhật hồ sơ">
                      Đặc tả hiện chưa có API sửa/xóa quản trị viên hoặc ảnh
                      quản trị viên.
                      {actor.admin_id === id
                        ? " Bạn có thể đổi mật khẩu trong Hồ sơ của tôi."
                        : ""}
                    </Unavailable>
                  )}
                  {editing && (
                    <ServerEntityForm
                      entity={entity}
                      row={row}
                      onClose={() => setEditing(false)}
                      onSaved={() => {
                        setEditing(false);
                        resource.reload();
                      }}
                    />
                  )}
                </>
              )}
            </div>
          );
        }}
      </ResourceState>
    </div>
  );
}

function SubjectStudents({ id }) {
  const { api } = useServer(),
    task = useTask();
  const [offset, setOffset] = useState(0),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [enrolling, setEnrolling] = useState(false),
    [studentId, setStudentId] = useState(""),
    [removing, setRemoving] = useState(null),
    [adding, setAdding] = useState(false),
    [sort, setSort] = useState(""),
    [status, setStatus] = useState("Enrolled"),
    [importing, setImporting] = useState(false);
  const path = `/subjects/${encodeURIComponent(id)}/students`,
    resource = useResource(
      path +
        queryString({
          limit: 25,
          offset,
          q: search,
          ...(!legacySource ? { sort: sortValue(sort) } : {}),
        }),
    );
  return (
    <section className="server-section">
      <div className="portal-section-heading">
        <h2>Sinh viên trong môn</h2>
        <Button
          onClick={() => {
            task.setError("");
            setEnrolling(true);
          }}
        >
          Ghi danh sinh viên
        </Button>
      </div>
      <div className="ui-actions server-context-actions">
        <a href={`#/app/attendance?course=${encodeURIComponent(id)}`}>
          Mở điểm danh →
        </a>
        <a href={`#/app/reports?course=${encodeURIComponent(id)}`}>
          Lịch sử điểm danh
        </a>
        <Button variant="quiet" onClick={() => setAdding(true)}>
          Tạo sinh viên mới
        </Button>
        <Button variant="quiet" onClick={() => setImporting(true)}>
          Nhập CSV vào môn
        </Button>
      </div>
      <form
        className="server-search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query);
          setOffset(0);
        }}
      >
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm trong môn…"
        />
        <Button variant="secondary" type="submit">
          Tìm kiếm
        </Button>
      </form>
      {!legacySource && (
        <details className="server-filters">
          <summary>Sắp xếp danh sách</summary>
          <Field
            label="Thứ tự sinh viên"
            as="select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setOffset(0);
            }}
            options={[
              { value: "", label: "Mặc định của server" },
              { value: "full_name", label: "Họ tên tăng dần" },
              { value: "-full_name", label: "Họ tên giảm dần" },
              { value: "student_id", label: "Mã sinh viên tăng dần" },
            ]}
          />
        </details>
      )}
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <DataTable
              caption="Sinh viên trong môn"
              rowKey="student_id"
              rows={data.items || []}
              columns={[
                {
                  key: "full_name",
                  label: "Sinh viên",
                  render: (row) => (
                    <span>
                      {row.full_name}
                      <small className="portal-block-muted">
                        {row.student_id}
                      </small>
                    </span>
                  ),
                },
                { key: "enrollment_status", label: "Trạng thái ghi danh" },
                {
                  key: "actions",
                  label: "Ghi danh",
                  render: (row) => (
                    <Button variant="quiet" onClick={() => setRemoving(row)}>
                      Bỏ khỏi môn
                    </Button>
                  ),
                },
              ]}
            />
            <Pager total={data.total} offset={offset} onChange={setOffset} />
          </>
        )}
      </ResourceState>
      {enrolling && (
        <Dialog
          open
          title="Ghi danh vào môn"
          description={id}
          onClose={() => {
            if (!task.busy) setEnrolling(false);
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setEnrolling(false)}
                disabled={task.busy}
              >
                Hủy
              </Button>
              <Button type="submit" form="enrollment" busy={task.busy}>
                Ghi danh
              </Button>
            </>
          }
        >
          <form
            id="enrollment"
            className="portal-form"
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async (signal) => {
                await api.request(path, {
                  method: "POST",
                  body: {
                    student_id: studentId.trim(),
                    enrollment_status: status || null,
                  },
                  signal,
                });
                setEnrolling(false);
                setStudentId("");
                resource.reload();
              });
            }}
          >
            <RequestError error={task.error} />
            <Field
              label="Mã sinh viên đã có"
              autoFocus
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            />
            <Field
              label="Trạng thái ghi danh"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              hint="Mặc định Enrolled; dùng giá trị thống nhất với server."
            />
          </form>
        </Dialog>
      )}
      {adding && (
        <ServerEntityForm
          entity="students"
          subjectId={id}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            resource.reload();
          }}
        />
      )}
      {importing && (
        <ImportJob
          type="students"
          initialSubjectId={id}
          onClose={() => {
            setImporting(false);
            resource.reload();
          }}
        />
      )}
      {removing && (
        <ServerConfirm
          title={`Bỏ ${removing.full_name || removing.student_id} khỏi môn?`}
          description="Chỉ hủy ghi danh vào môn này. Hồ sơ sinh viên được giữ lại."
          actionLabel="Bỏ khỏi môn"
          onClose={() => setRemoving(null)}
          onConfirm={async (signal) => {
            await api.request(
              `${path}/${encodeURIComponent(removing.student_id)}`,
              { method: "DELETE", signal },
            );
            resource.reload();
          }}
        />
      )}
    </section>
  );
}
