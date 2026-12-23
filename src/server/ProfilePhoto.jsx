import { useEffect, useRef, useState } from "react";
import { Button, Field, Notice } from "../ui";
import { UserCircle } from "../ui/icons";
import { FaceCamera } from "../camera";

// Server trả 404 PHOTO_NOT_FOUND khi hồ sơ có photo_path nhưng file ảnh không còn: coi như chưa có ảnh.
function useProfilePhoto(api, url, photoPath) {
  const [attempt, setAttempt] = useState(0),
    [image, setImage] = useState({ src: "", error: "", missing: false });
  useEffect(() => {
    if (!photoPath) {
      setImage({ src: "", error: "", missing: false });
      return;
    }
    const controller = new AbortController();
    let active = true,
      objectUrl = "";
    setImage({ src: "", error: "", missing: false });
    api
      .request(url, {
        signal: controller.signal,
        blob: true,
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setImage({ src: objectUrl, error: "", missing: false });
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((error) => {
        if (!active || error.name === "AbortError") return;
        setImage(
          error.status === 404 && error.code === "PHOTO_NOT_FOUND"
            ? { src: "", error: "", missing: true }
            : { src: "", error: error.message, missing: false },
        );
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, attempt, photoPath, url]);
  return {
    ...image,
    hasPhoto: Boolean(photoPath) && !image.missing,
    retry: () => setAttempt((value) => value + 1),
  };
}
function PhotoImage({ photo, alt, className }) {
  if (photo.error)
    return (
      <div className="server-photo-load-error" role="alert">
        <span>{photo.error}</span>
        <Button variant="quiet" onClick={photo.retry}>
          Thử lại
        </Button>
      </div>
    );
  if (!photo.src)
    return (
      <span className="server-photo-loading" role="status">
        Đang tải ảnh…
      </span>
    );
  return <img className={className} src={photo.src} alt={alt} />;
}
export function ProfilePhoto({ api, url, photoPath, alt }) {
  const photo = useProfilePhoto(api, url, photoPath);
  return (
    <div
      className={`server-student-profile-photo${photo.hasPhoto ? " has-photo" : ""}`}
    >
      {photo.hasPhoto ? (
        <PhotoImage
          photo={photo}
          alt={alt}
          className="server-student-profile-image"
        />
      ) : (
        <>
          <UserCircle size={64} />
          <span>Chưa có ảnh</span>
        </>
      )}
    </div>
  );
}
export function PhotoField({
  api,
  file,
  onChange,
  error,
  onError,
  url,
  photoPath,
  alt,
}) {
  const photo = useProfilePhoto(api, url, photoPath);
  const existingPhoto = photo.hasPhoto;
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
            <PhotoImage
              photo={photo}
              alt={alt}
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
