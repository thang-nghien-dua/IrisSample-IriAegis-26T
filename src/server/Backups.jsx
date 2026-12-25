import { useState } from "react";
import {
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  Notice,
  PageHeader,
} from "../ui";
import { Download, Plus, RotateCcw, Trash2 } from "../ui/icons";
import { useServer } from "./Session.jsx";
import { useTask } from "./use-task.js";
import { useResource } from "./hooks.js";
import { RequestError, ResourceState, ServerConfirm } from "./common.jsx";
import {
  backupCounts,
  backupTime,
  fileSize,
  isRestoreConfirmed,
  readBackupFile,
  RESTORE_WORD,
} from "./backup.js";

// Bản sao lưu gồm cả vector khuôn mặt nên có thể lâu hơn 20 giây mặc định.
const BACKUP_TIMEOUT = 120000;
const backupUrl = (id) => `/system/backups/${encodeURIComponent(id)}`;

export default function ServerBackups() {
  const { api, refreshActor } = useServer(),
    task = useTask(),
    resource = useResource("/system/backups");
  const [creating, setCreating] = useState(false),
    [removing, setRemoving] = useState(null),
    [restoring, setRestoring] = useState(null),
    [message, setMessage] = useState("");
  const download = (row) =>
    task.run(async (signal) => {
      const blob = await api.request(
        `${backupUrl(row.backup_id)}?download=true`,
        { signal, file: true, timeout: BACKUP_TIMEOUT },
      );
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `${row.backup_id}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url));
    });
  const chooseFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    task.run(async () => {
      const snapshot = await readBackupFile(file);
      setRestoring({ ...snapshot, file });
    });
  };
  return (
    <>
      <PageHeader
        title="Sao lưu & khôi phục"
        actions={
          <Button
            icon={Plus}
            onClick={() => {
              setMessage("");
              setCreating(true);
            }}
          >
            Tạo bản sao lưu
          </Button>
        }
      />
      {message && (
        <p role="status" className="server-feedback">
          {message}
        </p>
      )}
      <RequestError error={task.error} />
      <ResourceState resource={resource}>
        {(data) => (
          <DataTable
            variant="server-backups"
            caption="Các bản sao lưu trên server"
            rowKey="backup_id"
            rows={data.items || []}
            columns={[
              {
                key: "created_at",
                label: "Thời gian",
                render: (row) => (
                  <span>
                    <strong>{backupTime(row.created_at)}</strong>
                    <small className="portal-block-muted">
                      {row.note || "Không có ghi chú"}
                    </small>
                  </span>
                ),
              },
              {
                key: "counts",
                label: "Nội dung",
                render: (row) => (
                  <span>
                    {backupCounts(row.counts)}
                    <small className="portal-block-muted">
                      {fileSize(row.size_bytes)}
                    </small>
                  </span>
                ),
              },
              {
                key: "actions",
                label: "Thao tác",
                render: (row) => (
                  <div className="ui-actions">
                    <Button
                      variant="quiet"
                      icon={RotateCcw}
                      aria-label={`Khôi phục ${row.backup_id}`}
                      onClick={() => {
                        setMessage("");
                        setRestoring(row);
                      }}
                    >
                      Khôi phục
                    </Button>
                    <Button
                      variant="quiet"
                      icon={Download}
                      disabled={task.busy}
                      aria-label={`Tải về ${row.backup_id}`}
                      onClick={() => download(row)}
                    >
                      Tải về
                    </Button>
                    <Button
                      variant="quiet-danger"
                      icon={Trash2}
                      aria-label={`Xóa ${row.backup_id}`}
                      onClick={() => setRemoving(row)}
                    >
                      Xóa
                    </Button>
                  </div>
                ),
              },
            ]}
            empty={<EmptyState title="Chưa có bản sao lưu" />}
          />
        )}
      </ResourceState>
      <section className="server-section server-narrow">
        <h2>Khôi phục từ file</h2>
        <Field
          label="File sao lưu (.json)"
          type="file"
          accept=".json,application/json"
          disabled={task.busy}
          onChange={chooseFile}
          hint="Dùng file đã tải về từ trang này. File chứa thông tin cá nhân và khuôn mặt, chỉ lưu ở nơi an toàn."
        />
      </section>
      {creating && (
        <CreateBackup
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            setMessage("Đã tạo bản sao lưu.");
            resource.reload();
          }}
        />
      )}
      {restoring && (
        <RestoreBackup
          backup={restoring}
          onClose={() => setRestoring(null)}
          onRestored={async (result) => {
            setRestoring(null);
            setMessage(
              `Đã khôi phục ${result?.total_restored ?? 0} bản ghi: ${backupCounts(result?.restored_counts)}.`,
            );
            resource.reload();
            // Hồ sơ của người đang đăng nhập cũng có thể vừa bị ghi lại.
            await refreshActor().catch(() => {});
          }}
        />
      )}
      {removing && (
        <ServerConfirm
          title="Xóa bản sao lưu?"
          description={`Bản lúc ${backupTime(removing.created_at)} sẽ bị xóa hẳn khỏi server.`}
          onClose={() => setRemoving(null)}
          onConfirm={async (signal) => {
            await api.request(backupUrl(removing.backup_id), {
              method: "DELETE",
              signal,
            });
            setMessage("Đã xóa bản sao lưu.");
            resource.reload();
          }}
        />
      )}
    </>
  );
}

function CreateBackup({ onSaved, onClose }) {
  const { api } = useServer(),
    task = useTask(),
    [note, setNote] = useState("");
  return (
    <Dialog
      open
      title="Tạo bản sao lưu"
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={task.busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="create-backup" busy={task.busy}>
            Sao lưu
          </Button>
        </>
      }
    >
      <form
        id="create-backup"
        className="portal-form"
        onSubmit={(event) => {
          event.preventDefault();
          task.run(async (signal) => {
            await api.request("/system/backups", {
              method: "POST",
              body: note.trim() ? { note: note.trim() } : {},
              signal,
              timeout: BACKUP_TIMEOUT,
            });
            onSaved();
          });
        }}
      >
        <RequestError error={task.error} />
        <Field
          label="Ghi chú (tùy chọn)"
          autoFocus
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </form>
    </Dialog>
  );
}

function RestoreBackup({ backup, onRestored, onClose }) {
  const { api } = useServer(),
    task = useTask(),
    [confirm, setConfirm] = useState("");
  return (
    <Dialog
      open
      title="Khôi phục dữ liệu?"
      onClose={() => {
        if (!task.busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={task.busy} onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="danger"
            type="submit"
            form="restore-backup"
            disabled={!isRestoreConfirmed(confirm)}
            busy={task.busy}
          >
            Khôi phục
          </Button>
        </>
      }
    >
      <form
        id="restore-backup"
        className="portal-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isRestoreConfirmed(confirm)) return;
          task.run(async (signal) => {
            let path = `${backupUrl(backup.backup_id)}/restore`,
              body;
            if (backup.file) {
              path = "/system/restore";
              body = new FormData();
              body.set("file", backup.file, backup.file.name);
            }
            const data = await api.request(path, {
              method: "POST",
              body,
              signal,
              timeout: BACKUP_TIMEOUT,
            });
            await onRestored(data.result);
          });
        }}
      >
        <RequestError error={task.error} />
        <p>
          {backup.file ? `${backup.file.name}, sao lưu` : "Bản sao lưu"} lúc{" "}
          <strong>{backupTime(backup.created_at)}</strong>:{" "}
          {backupCounts(backup.counts)}.
        </p>
        <Notice tone="warning" title="Không hoàn tác được">
          Dữ liệu hiện tại bị ghi đè theo bản này, kể cả mật khẩu và quyền của
          tài khoản. Mục đã xóa sau lúc sao lưu sẽ hiện lại, mục thêm sau đó
          vẫn còn. Nên tạo một bản sao lưu mới trước khi làm.
        </Notice>
        <Field
          label={`Gõ ${RESTORE_WORD} để xác nhận`}
          autoFocus
          autoComplete="off"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </form>
    </Dialog>
  );
}
