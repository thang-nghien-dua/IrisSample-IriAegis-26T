import { Fragment, useEffect, useRef, useState } from "react";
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
import { Edit2, FileUp, Mail, Phone, Plus, Trash2 } from "../ui/icons";
import { useTask } from "./use-task.js";
import { useServer } from "./Session.jsx";
import { queryString, unwrap } from "./client.js";
import { useAllPages, useResource } from "./hooks.js";
import {
  Pager,
  RequestError,
  ResourceState,
  ServerConfirm,
  Unavailable,
} from "./common.jsx";
import { ImportJob } from "./Jobs.jsx";
import { AdminEditForm, AdminFacePanel } from "./Admins.jsx";
import { PhotoField, ProfilePhoto } from "./ProfilePhoto.jsx";
import EnrollDialog from "./EnrollDialog.jsx";
import FaceRequests from "./FaceRequests.jsx";
import {
  roleLabel,
  ROLE_OPTIONS,
  SEMESTER_LABELS,
  semesterState,
  statusLabel,
  timeSlotLabel,
} from "./labels.js";
import { SubjectCount } from "./SubjectCount.jsx";
import { entityBody, legacySource, sortValue } from "./contract.js";
import { invitationNotice } from "./invitation.js";
import { SubjectPicker } from "./SubjectPicker.jsx";
import { InstructorPicker } from "./InstructorPicker.jsx";
import {
  normalizeTimeSlot,
  phoneValue,
  photoErrorMessage,
  SUBJECT_STATUSES,
  TIME_SLOT_EXAMPLE,
  validateEntity,
} from "./validation.js";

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
    label: "Tài khoản & phân quyền",
    single: "tài khoản",
    detail: "admin",
  },
};
const fields = {
  students: [
    ["student_id", "Mã sinh viên", "text", true],
    ["full_name", "Họ tên", "text", true],
    ["email", "Email", "email"],
    ["phone", "Số điện thoại", "tel"],
    ["class_name", "Lớp", "text"],
  ],
  courses: [
    ["subject_id", "Mã môn học", "text", true],
    ["subject_name", "Tên môn học", "text", true],
    ["instructor_id", "Giảng viên phụ trách", "instructor"],
    ["subject_status", "Trạng thái môn", "select"],
    ["credits", "Số tín chỉ", "number"],
    ["description", "Mô tả", "textarea"],
    ["time_slot", "Lịch học", "text"],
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
// Form môn học chia hai nhóm; tiêu đề đứng trước ô đầu tiên của nhóm (UX-010).
const FIELD_GROUPS = {
  subject_id: "Thông tin môn",
  time_slot: "Lịch học và học kỳ",
};
// Môn cũ có thể đang mang trạng thái lạ: vẫn hiện ra để người dùng biết và chọn lại.
function subjectStatusOptions(current) {
  const options = Object.entries(SUBJECT_STATUSES).map(([value, label]) => ({
    value,
    label: `${label} (${value})`,
  }));
  return current && !Object.keys(SUBJECT_STATUSES).includes(current)
    ? [{ value: current, label: `${current} (không hợp lệ)` }, ...options]
    : options;
}
// photo_path chỉ cho biết hồ sơ có lưu ảnh, không có nghĩa ảnh đạt kiểm tra khuôn mặt.
const photoColumn = (rows = []) =>
  rows.some((row) => "photo_path" in row)
    ? [
        {
          key: "photo",
          label: "Ảnh",
          render: (row) =>
            row.photo_path ? (
              <Badge tone="success">Có thông tin ảnh</Badge>
            ) : (
              <Badge tone="warning">Chưa đăng ký ảnh</Badge>
            ),
        },
      ]
    : [];
// Server bản cũ chưa trả student_count thì ẩn cột, không gọi thêm API cho từng môn.
const studentCountColumn = (rows = []) =>
  rows.some((row) => Number.isInteger(row.student_count))
    ? [
        {
          key: "student_count",
          label: "Sĩ số",
          render: (row) =>
            Number.isInteger(row.student_count)
              ? `${row.student_count} sinh viên`
              : "—",
        },
      ]
    : [];
const studentPhotoUrl = (id) => `/students/${encodeURIComponent(id)}/photo`;
function dateInputValue(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}
function dateApiValue(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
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
    subject_id: row?.subject_id || subjectId || "",
    role: row?.role || "ADMIN",
  }));
  const [repeat, setRepeat] = useState(""),
    [photo, setPhoto] = useState(null),
    [invalid, setInvalid] = useState({});
  const [photoError, setPhotoError] = useState(""),
    [savedMessage, setSavedMessage] = useState("");
  const editing = !!row;
  const formRef = useRef(null),
    [rejections, setRejections] = useState(0);
  const reject = (errors) => {
    setInvalid(errors);
    task.setError("Kiểm tra lại các ô được đánh dấu.");
    setRejections((count) => count + 1);
  };
  // Chạy sau effect của RequestError nên ô sai giữ được focus.
  useEffect(() => {
    if (rejections)
      formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [rejections]);
  async function save(event) {
    event.preventDefault();
    if (savedMessage) return;
    const errors = validateEntity(entity, values);
    const instructorId = String(values.instructor_id ?? "").trim();
    const checksInstructor =
      entity === "courses" &&
      actor.role === "SUPER_ADMIN" &&
      instructorId !== (row?.instructor_id || "");
    setInvalid(errors);
    if (Object.keys(errors).length) {
      reject(errors);
      return;
    }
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
      // BUG-SUB-024: server báo lỗi 500 khi mã không tồn tại, nên kiểm tra trước khi lưu.
      if (checksInstructor && instructorId) {
        try {
          await api.request(`/admins/${encodeURIComponent(instructorId)}`, {
            signal,
          });
        } catch (error) {
          if (error.status !== 404) throw error;
          reject({
            instructor_id:
              "Tài khoản giảng viên này không còn tồn tại. Hãy chọn người khác.",
          });
          return;
        }
      }
      const body = entityBody(
        entity,
        {
          ...values,
          ...(values.phone ? { phone: phoneValue(values.phone) } : {}),
          ...(entity === "courses" ? { instructor_id: instructorId } : {}),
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
      let photoForm;
      if (withPhoto) {
        photoForm = new FormData();
        // PUT multipart của server Nhóm 1 chỉ đổi ảnh và bỏ qua các ô chữ, nên khi sửa chỉ gửi ảnh ở đây.
        if (!editing)
          Object.entries(body).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "")
              photoForm.set(key, value);
          });
        photoForm.set(
          "photo",
          photo,
          photo.type === "image/png" ? "face.png" : "face.jpg",
        );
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
          result = await send(photoForm);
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
      if (entity === "students" && editing)
        setSavedMessage(
          photo
            ? "Đã cập nhật ảnh khuôn mặt và thông tin sinh viên."
            : "Đã cập nhật thông tin sinh viên.",
        );
      onSaved(result, body);
    });
  }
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
          {!savedMessage && (
            <Button variant="secondary" disabled={task.busy} onClick={onClose}>
              Hủy
            </Button>
          )}
          <Button
            type="submit"
            form="server-entity"
            disabled={Boolean(savedMessage)}
            busy={task.busy}
          >
            {savedMessage ? "Đã lưu" : saveLabel}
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
      <form
        ref={formRef}
        id="server-entity"
        className="portal-form"
        onSubmit={save}
      >
        <RequestError error={task.error} />
        {savedMessage && <Notice tone="success">{savedMessage}</Notice>}
        {fields[entity]
          .filter(
            ([key]) =>
              !(
                entity === "courses" &&
                key === "instructor_id" &&
                actor.role !== "SUPER_ADMIN"
              ) &&
              !(legacySource && key === "admin_id"),
          )
          .map(([key, label, type, required], index) => (
            <Fragment key={key}>
            {entity === "courses" && FIELD_GROUPS[key] && (
              <h3 className="server-form-group">{FIELD_GROUPS[key]}</h3>
            )}
            {type === "instructor" ? (
              <InstructorPicker
                label={label}
                value={values[key]}
                // Server Nhóm 1 chưa hỗ trợ bỏ trống giảng viên của môn đã phân công.
                clearable={!row?.instructor_id}
                error={invalid[key] || undefined}
                onChange={(next) => {
                  setValues({ ...values, [key]: next });
                  if (invalid[key]) setInvalid({ ...invalid, [key]: "" });
                }}
              />
            ) : (
            <Field
              label={label}
              {...(type === "select"
                ? {
                    as: "select",
                    options: subjectStatusOptions(row?.subject_status),
                  }
                : type === "textarea"
                  ? { as: "textarea", rows: 4, maxLength: 2000 }
                  : type === "number"
                    ? { type, min: 1, max: 30, step: 1, inputMode: "numeric" }
                    : { type })}
              required={required}
              disabled={editing && key === config.key}
              autoFocus={index === 0}
              autoComplete={type === "password" ? "new-password" : undefined}
              minLength={
                type === "password" && entity === "admins" ? 6 : undefined
              }
              {...(key === "semester_end_date"
                ? { min: dateInputValue(values.semester_start_date) }
                : {})}
              value={
                type === "date" ? dateInputValue(values[key]) : values[key]
              }
              onChange={(event) => {
                setSavedMessage("");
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
                      : key === "password"
                        ? "Tối thiểu 6 ký tự"
                        : entity === "students" && key === "email" && !editing
                          ? "Tài khoản và mật khẩu đăng nhập sẽ được gửi về email này. Để trống thì chưa tạo tài khoản."
                          : undefined
              }
            />
            )}
            </Fragment>
          ))}
        {entity === "admins" && !legacySource && (
          <Field
            label="Vai trò"
            as="select"
            value={values.role}
            onChange={(e) => setValues({ ...values, role: e.target.value })}
            options={ROLE_OPTIONS}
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
        <PhotoField
          api={api}
          file={photo}
          onChange={(next) => {
            setPhoto(next);
            setPhotoError("");
            setSavedMessage("");
          }}
          error={photoError}
          onError={(message) => {
            setPhotoError(message);
            setSavedMessage("");
          }}
          url={studentPhotoUrl(row?.student_id)}
          photoPath={row?.photo_path}
          alt={`Ảnh khuôn mặt của ${row?.student_id}`}
        />
      )}
    </Dialog>
  );
}

function FilterSelect({ label, options, ...props }) {
  return (
    <select {...props} className="ui-input" aria-label={label}>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
}
// Email dài thì xuống dòng ngay trước @ thay vì bị cắt (UX-016, UX-034).
function EmailText({ value }) {
  const [name, ...domain] = String(value || "Chưa cập nhật").split("@");
  return (
    <span className="server-cell-email">
      {name}
      {domain.length > 0 && (
        <>
          <wbr />@{domain.join("@")}
        </>
      )}
    </span>
  );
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
    [semester, setSemester] = useState(params.get("semester") || ""),
    [photo, setPhoto] = useState(params.get("has_photo") || ""),
    [role, setRole] = useState(params.get("role") || "");
  const [form, setForm] = useState(null),
    [removing, setRemoving] = useState(null),
    [importing, setImporting] = useState(false),
    [message, setMessage] = useState(""),
    [invitation, setInvitation] = useState(null);
  const serverFilters = {
    sort,
    ...(entity === "courses"
      ? { instructor_id: instructor }
      : entity === "admins"
        ? { role }
        : { has_photo: photo }),
  };
  const filters = {
    ...serverFilters,
    ...(entity === "courses" ? { status, semester } : {}),
  };
  // Server Nhóm 1 bỏ qua tham số role (BUG-WEB-ADM-006) và không lọc môn theo trạng thái, học kỳ,
  // nên với các bộ lọc này Web tải đủ danh sách rồi tự lọc và chia trang.
  const local =
    entity === "admins"
      ? !!role
      : entity === "courses" && !!(status || semester);
  const listPath = (page) =>
    config.path +
    queryString({
      q: search,
      ...page,
      ...serverFilters,
      sort: sortValue(sort),
    });
  const paged = useResource(local ? null : listPath({ limit: 25, offset })),
    all = useAllPages(local ? listPath() : null, config.key);
  const matches = all.data?.items.filter((row) =>
    entity === "admins"
      ? row.role === role
      : (!status || row.subject_status === status) &&
        (!semester || semesterState(row, new Date()) === semester),
  );
  const resource = local
    ? {
        ...all,
        data: matches && {
          items: matches.slice(offset, offset + 25),
          total: matches.length,
        },
      }
    : paged;
  // Server bản cũ bỏ qua has_photo và không trả trường này, khi đó ẩn bộ lọc để không lọc sai.
  const [photoFilter, setPhotoFilter] = useState(!!photo);
  const hasPhotoField =
    entity === "students" &&
    !!resource.data?.items.some((row) => "has_photo" in row);
  useEffect(() => {
    if (hasPhotoField) setPhotoFilter(true);
  }, [hasPhotoField]);
  const filtered = !!(
    search ||
    photo ||
    role ||
    status ||
    semester ||
    instructor
  );
  function clearFilters() {
    setQuery("");
    setSearch("");
    setOffset(0);
    setPhoto("");
    setRole("");
    setStatus("");
    setSemester("");
    setInstructor("");
    window.history.replaceState(
      null,
      "",
      `#/app/${entity}${queryString({ sort })}`,
    );
  }
  const change = (set) => (event) => {
    set(event.target.value);
    setOffset(0);
  };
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
              <Button
                variant="secondary"
                icon={FileUp}
                onClick={() => setImporting(true)}
              >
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
      {invitation && (
        <Notice {...invitation} onDismiss={() => setInvitation(null)} />
      )}
      <form
        className="server-search server-search--filters"
        onSubmit={(event) => {
          event.preventDefault();
          remember(query, 0);
        }}
      >
        <SearchField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Tìm mã, tên ${config.single}…`}
        />
        <Button variant="secondary" type="submit">
          Tìm kiếm
        </Button>
        <div className="server-inline-filters">
          {entity === "courses" && (
            <>
              <FilterSelect
                label="Lọc học kỳ"
                value={semester}
                onChange={change(setSemester)}
                options={[
                  ["", "Mọi học kỳ"],
                  ...Object.entries(SEMESTER_LABELS),
                ]}
              />
              <FilterSelect
                label="Lọc trạng thái"
                value={status}
                onChange={change(setStatus)}
                options={[
                  ["", "Mọi trạng thái"],
                  ...Object.entries(SUBJECT_STATUSES),
                ]}
              />
            </>
          )}
          {photoFilter && (
            <FilterSelect
              label="Lọc theo ảnh"
              value={photo}
              onChange={change(setPhoto)}
              options={[
                ["", "Ảnh: tất cả"],
                ["true", "Có thông tin ảnh"],
                ["false", "Chưa đăng ký ảnh"],
              ]}
            />
          )}
          {entity === "admins" && actor.role === "SUPER_ADMIN" && (
            <FilterSelect
              label="Lọc vai trò"
              value={role}
              onChange={change(setRole)}
              options={[
                ["", "Mọi vai trò"],
                ...ROLE_OPTIONS.map(({ value, label }) => [value, label]),
              ]}
            />
          )}
          <FilterSelect
            label="Sắp xếp"
            value={sort}
            onChange={change(setSort)}
            options={[
              ["", "Sắp xếp mặc định"],
              ...sortKeys.flatMap(([value, label]) => [
                [value, `${label} tăng dần`],
                [`-${value}`, `${label} giảm dần`],
              ]),
            ]}
          />
          {filtered && (
            <Button variant="quiet" onClick={clearFilters}>
              Xóa lọc
            </Button>
          )}
        </div>
      </form>
      {entity === "courses" && (
        <details className="server-filters">
          <summary>Lọc theo giảng viên</summary>
          <div className="portal-form">
            <Field
              label="Mã giảng viên phụ trách"
              value={instructor}
              onChange={change(setInstructor)}
            />
          </div>
        </details>
      )}
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <DataTable
              variant={`server-directory server-directory--${entity}`}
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
                        {[
                          entity === "students"
                            ? `MSSV: ${row.student_id}`
                            : row[config.key],
                        ]
                          .filter(Boolean)
                          .join(" · ")}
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
                        {timeSlotLabel(row.time_slot)}
                        <small className="portal-block-muted">
                          {row.semester_start_date || row.semester_end_date
                            ? `${row.semester_start_date || "—"} — ${row.semester_end_date || "—"}`
                            : "Chưa có thời gian học kỳ"}
                        </small>
                      </span>
                    ) : (
                      <EmailText value={row.email} />
                    ),
                },
                ...(entity === "students"
                  ? [
                      {
                        key: "class_name",
                        label: "Lớp",
                        render: (row) =>
                          row.class_name || (
                            <span className="server-cell-empty">—</span>
                          ),
                      },
                    ]
                  : []),
                ...(entity === "courses"
                  ? [
                      {
                        key: "subject_status",
                        label: "Trạng thái",
                        render: (row) => (
                          <Badge>{statusLabel(row.subject_status)}</Badge>
                        ),
                      },
                      ...studentCountColumn(data.items),
                    ]
                  : []),
                ...(entity === "students" ? photoColumn(data.items) : []),
                ...(entity === "admins"
                  ? [
                      {
                        key: "admin_code",
                        label: "Mã giảng viên",
                        render: (row) => row.admin_code || "—",
                      },
                      {
                        key: "role",
                        label: "Vai trò",
                        render: (row) => (
                          <span className="server-admin-badges">
                            <Badge>{roleLabel(row.role)}</Badge>
                            {row.is_active === true && (
                              <Badge tone="success">Hoạt động</Badge>
                            )}
                            {row.is_active === false && (
                              <Badge tone="danger">Đã khóa</Badge>
                            )}
                          </span>
                        ),
                      },
                    ]
                  : []),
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
                      {/* Server không cho tự xóa tài khoản đang đăng nhập. */}
                      {!(
                        entity === "admins" && row.admin_id === actor.admin_id
                      ) && (
                        <Button
                          variant="quiet-danger"
                          icon={Trash2}
                          aria-label={`Xóa ${row[config.key]}`}
                          onClick={() => setRemoving(row)}
                        >
                          Xóa
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
              empty={
                <EmptyState
                  title={
                    filtered
                      ? "Không tìm thấy kết quả"
                      : `Chưa có ${config.single}`
                  }
                  action={
                    (mayCreate || filtered) && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          filtered ? clearFilters() : setForm({})
                        }
                      >
                        {filtered ? "Xem tất cả" : `Thêm ${config.single}`}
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
      {form && entity === "admins" && form.admin_id && (
        <AdminEditForm
          row={form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            setMessage("Đã cập nhật tài khoản.");
            resource.reload();
          }}
        />
      )}
      {form && !(entity === "admins" && form.admin_id) && (
        <ServerEntityForm
          entity={entity}
          row={form[config.key] ? form : null}
          onClose={() => setForm(null)}
          onSaved={(result, submitted) => {
            if (entity === "students" && form[config.key]) {
              resource.reload();
              return;
            }
            const createdStudent = entity === "students" && !form[config.key];
            setForm(null);
            setInvitation(
              createdStudent ? invitationNotice(result, submitted) : null,
            );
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
          description={
            entity === "admins"
              ? "Tài khoản này sẽ không đăng nhập được nữa và email không dùng lại được cho tài khoản mới. Các môn đang phụ trách không tự chuyển sang người khác."
              : "Bản ghi sẽ được xóa mềm trên server. Thao tác này khác với bỏ sinh viên khỏi một môn học."
          }
          onClose={() => setRemoving(null)}
          onConfirm={async (signal) => {
            await api.request(
              `${config.path}/${encodeURIComponent(removing[config.key])}`,
              { method: "DELETE", signal },
            );
            setInvitation(null);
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
  const [editing, setEditing] = useState(false),
    [rosterVersion, setRosterVersion] = useState(0);
  const back = params.get("return")?.startsWith(`#/app/${entity}`)
    ? params.get("return")
    : `#/app/${entity}`;
  if (forbidden)
    return (
      <Unavailable title="Không có quyền">
        Bạn không có quyền xem tài khoản này.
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
                    <ProfilePhoto
                      api={api}
                      url={studentPhotoUrl(row.student_id || id)}
                      photoPath={row.photo_path}
                      alt={`Ảnh khuôn mặt của ${row.full_name || row.student_id || id}`}
                    />
                    <dl className="server-student-profile-details">
                      {[
                        ["MSSV", row.student_id || id],
                        ["Họ tên", row.full_name || "Chưa cập nhật"],
                        ["Email", row.email || "Chưa cập nhật"],
                        ["Điện thoại", row.phone || "Chưa cập nhật"],
                        ["Lớp", row.class_name || "Chưa cập nhật"],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}:</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  {!row.photo_path && (
                    <p className="ui-hint server-photo-hint">
                      Chưa đăng ký ảnh. Về danh sách Sinh viên, bấm Sửa rồi chụp
                      hoặc chọn ảnh khuôn mặt.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <PageHeader
                    title={row[config.name] || id}
                    description={id}
                    actions={
                      entity !== "students" && (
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
                    {entity === "courses" && (
                      <div>
                        <dt>Sĩ số</dt>
                        <dd>
                          <SubjectCount
                            key={rosterVersion}
                            id={id}
                            fallback="Chưa đếm được"
                          />
                        </dd>
                      </div>
                    )}
                    {(entity === "courses"
                      ? [
                          ["time_slot", "Lịch học"],
                          ["subject_status", "Trạng thái"],
                          ["instructor_id", "Giảng viên"],
                          ["semester_start_date", "Bắt đầu học kỳ"],
                          ["semester_end_date", "Kết thúc học kỳ"],
                          ["credits", "Số tín chỉ"],
                          ["description", "Mô tả"],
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
                        <dd>
                          {(key === "date_of_birth"
                            ? String(row[key] || "").replace(
                                /^(\d{4})-(\d{2})-(\d{2})$/,
                                "$3/$2/$1",
                              )
                            : key === "time_slot"
                              ? timeSlotLabel(row.time_slot)
                              : key === "subject_status"
                                ? statusLabel(row.subject_status)
                                : key === "role"
                                  ? roleLabel(row.role)
                                  : row[key]) || "Chưa cập nhật"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {entity === "courses" && <FaceRequests key={id} subjectId={id} />}
                  {entity === "courses" && (
                    <SubjectStudents
                      id={id}
                      name={row.subject_name}
                      onChanged={() => setRosterVersion((value) => value + 1)}
                    />
                  )}
                  {entity === "admins" && (
                    <AdminFacePanel admin={row} onChanged={resource.reload} />
                  )}
                  {editing && entity === "admins" && (
                    <AdminEditForm
                      row={row}
                      onClose={() => setEditing(false)}
                      onSaved={() => {
                        setEditing(false);
                        resource.reload();
                      }}
                    />
                  )}
                  {editing && entity === "courses" && (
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

function SubjectStudents({ id, name, onChanged }) {
  const { api } = useServer();
  const [offset, setOffset] = useState(0),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [enrolling, setEnrolling] = useState(false),
    [removing, setRemoving] = useState(null),
    [adding, setAdding] = useState(false),
    [invitation, setInvitation] = useState(null),
    [sort, setSort] = useState(""),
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
  // Tải lại cả danh sách lẫn sĩ số ở phần tóm tắt môn.
  const reload = () => {
    resource.reload();
    onChanged();
  };
  return (
    <section className="server-section">
      <div className="portal-section-heading">
        <h2>Sinh viên trong môn</h2>
        <Button onClick={() => setEnrolling(true)}>Ghi danh sinh viên</Button>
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
        <Button variant="quiet" icon={FileUp} onClick={() => setImporting(true)}>
          Nhập CSV vào môn
        </Button>
      </div>
      {invitation && (
        <Notice {...invitation} onDismiss={() => setInvitation(null)} />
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
                        MSSV: {row.student_id}
                      </small>
                    </span>
                  ),
                },
                ...photoColumn(data.items),
                { key: "enrollment_status", label: "Trạng thái ghi danh" },
                {
                  key: "actions",
                  label: "Ghi danh",
                  render: (row) => (
                    <Button
                      variant="quiet-danger"
                      onClick={() => setRemoving(row)}
                    >
                      Hủy ghi danh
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
        <EnrollDialog
          id={id}
          path={path}
          onChanged={reload}
          onClose={() => setEnrolling(false)}
        />
      )}
      {adding && (
        <ServerEntityForm
          entity="students"
          subjectId={id}
          onClose={() => setAdding(false)}
          onSaved={(result, submitted) => {
            setAdding(false);
            setInvitation(invitationNotice(result, submitted));
            reload();
          }}
        />
      )}
      {importing && (
        <ImportJob
          type="students"
          initialSubjectId={id}
          onClose={() => {
            setImporting(false);
            reload();
          }}
        />
      )}
      {removing && (
        <ServerConfirm
          title={`Hủy ghi danh ${removing.full_name || removing.student_id}?`}
          description={`MSSV ${removing.student_id} sẽ không còn trong môn ${name || id} (${id}) và không được tính trong Tổng hợp học kỳ. Hồ sơ sinh viên và lịch sử điểm danh được giữ lại. Có thể ghi danh lại khi cần.`}
          actionLabel="Hủy ghi danh"
          cancelLabel="Quay lại"
          onClose={() => setRemoving(null)}
          onConfirm={async (signal) => {
            await api.request(
              `${path}/${encodeURIComponent(removing.student_id)}`,
              { method: "DELETE", signal },
            );
            reload();
          }}
        />
      )}
    </section>
  );
}
