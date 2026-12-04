"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { btnPrimary } from "@/components/ui/kit";
import { ImageDropZone } from "@/components/upload/ImageDropZone";
import { ImageCropModal, type CropSpec } from "@/components/upload/ImageCropModal";
import styles from "@/components/upload/ImageUpload.module.css";
import { useLanguage } from "@/lib/i18n-client";
import { tr } from "@/lib/i18n";

const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const COVER_CROP_SPEC: CropSpec = {
  title: "Cắt ảnh bìa hồ sơ (3:1)",
  shape: "rect",
  aspect: 3,
  outputWidth: 1800,
  outputHeight: 600,
  maxBytes: MAX_OUTPUT_BYTES,
  fileNamePrefix: "cover",
};

function assignSingleFile(input: HTMLInputElement | null, file: File | null) {
  if (!input) return;
  if (!file) {
    input.value = "";
    return;
  }
  if (typeof DataTransfer === "undefined") return;
  try {
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
  } catch {
    // Bỏ qua nếu môi trường không hỗ trợ gán DataTransfer
  }
}

export function CoverPicker({
  currentUrl,
  enabled,
}: {
  currentUrl: string | null;
  enabled: boolean;
}) {
  const language = useLanguage();
  const cropSpec = { ...COVER_CROP_SPEC, title: tr(language, "Cắt ảnh bìa hồ sơ (3:1)", "Crop profile cover (3:1)") };
  const id = useId();
  const formInputRef = useRef<HTMLInputElement>(null);
  const replacePickerRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [croppedFile, setCroppedFile] = useState<File | null>(null);
  const [lastSourceFile, setLastSourceFile] = useState<File | null>(null);
  const [pendingSource, setPendingSource] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const [bannerDragging, setBannerDragging] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!croppedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(croppedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [croppedFile]);

  function handleIncomingFiles(files: File[]) {
    if (!enabled) return;
    const selected = files[0];
    setError("");
    if (!selected) return;
    if (!ALLOWED_TYPES.has(selected.type)) {
      setError(tr(language, "Chỉ nhận ảnh JPG, PNG hoặc WebP.", "JPG, PNG or WebP images only."));
      return;
    }
    if (selected.size < 1 || selected.size > MAX_SOURCE_BYTES) {
      setError(tr(language, "Ảnh nguồn quá lớn (tối đa 20MB trước khi cắt).", "The source image is too large (20MB max before cropping)."));
      return;
    }
    setPendingSource(selected);
  }

  function handleConfirmCrop(file: File) {
    setCroppedFile(file);
    setLastSourceFile(pendingSource);
    setPendingSource(null);
    setRemove(false);
    setError("");
    assignSingleFile(formInputRef.current, file);
  }

  function clearSelection() {
    setCroppedFile(null);
    setLastSourceFile(null);
    setPendingSource(null);
    setError("");
    assignSingleFile(formInputRef.current, null);
  }

  const displayedBannerUrl = previewUrl ?? (!remove ? currentUrl : null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {tr(language, "Ảnh bìa hồ sơ (banner 3:1 · JPG, PNG, WebP · tối đa 5MB)", "Profile cover (3:1 banner · JPG, PNG, WebP · up to 5MB)")}
        </label>
        {croppedFile && <span className={styles.avatarBadge}>{tr(language, "Ảnh bìa mới · chưa lưu", "New cover · not saved")}</span>}
      </div>

      {/* Input thật gắn với FormData của form hồ sơ */}
      <input
        ref={formInputRef}
        type="file"
        name="cover"
        accept="image/jpeg,image/png,image/webp"
        disabled={!enabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
      <input
        ref={replacePickerRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={!enabled}
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          if (picked.length) handleIncomingFiles(picked);
        }}
      />

      {displayedBannerUrl ? (
        <div
          className={`${styles.coverBanner} ${bannerDragging ? styles.coverBannerDragging : ""}`}
          onDragEnter={(e) => {
            e.preventDefault();
            if (!enabled) return;
            dragDepthRef.current += 1;
            setBannerDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (enabled) e.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
            if (dragDepthRef.current === 0) setBannerDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            dragDepthRef.current = 0;
            setBannerDragging(false);
            if (!enabled) return;
            const dropped = Array.from(e.dataTransfer.files ?? []);
            if (dropped.length) handleIncomingFiles([dropped[0]]);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayedBannerUrl}
            alt={previewUrl ? tr(language, "Ảnh bìa mới xem trước", "New cover preview") : tr(language, "Ảnh bìa hiện tại", "Current cover")}
            width={1800}
            height={600}
            onError={() => {
              if (croppedFile) {
                clearSelection();
                setError(tr(language, "Không đọc được ảnh này. Hãy chọn ảnh hợp lệ.", "This image could not be read. Choose a valid image."));
              }
            }}
          />
          {enabled && (
            <div className={styles.coverOverlay}>
              <div className="flex flex-wrap gap-2">
                {lastSourceFile && (
                  <button
                    type="button"
                    onClick={() => setPendingSource(lastSourceFile)}
                    className={styles.coverOverlayBtn}
                  >
                    {tr(language, "Căn chỉnh lại", "Adjust crop")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => replacePickerRef.current?.click()}
                  className={styles.coverOverlayBtn}
                >
                  {tr(language, "Thay ảnh bìa", "Replace cover")}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <ImageDropZone
          id={id}
          disabled={!enabled}
          title={
            enabled
              ? tr(language, "Kéo thả ảnh bìa vào đây", "Drop a cover image here")
              : tr(language, "Ảnh bìa chưa được kích hoạt trên môi trường này", "Cover images are not enabled in this environment")
          }
          subtitle={
            enabled
              ? tr(language, "Hiển thị dạng banner ngang 3:1 trên hồ sơ công khai. JPG, PNG, WebP tối đa 5MB.", "Shown as a 3:1 banner on your public profile. JPG, PNG and WebP up to 5MB.")
              : tr(language, "Bạn vẫn có thể cập nhật avatar và thông tin cá nhân.", "You can still update your avatar and profile details.")
          }
          buttonLabel={tr(language, "Chọn ảnh bìa từ thiết bị", "Choose cover from device")}
          onFiles={handleIncomingFiles}
        />
      )}

      {displayedBannerUrl && enabled && (
        <div className={styles.actionRow}>
          <button
            type="button"
            onClick={() => replacePickerRef.current?.click()}
            className={styles.actionBtn}
          >
            {tr(language, "Thay thế ảnh bìa", "Replace cover")}
          </button>
          {lastSourceFile && (
            <button
              type="button"
              onClick={() => setPendingSource(lastSourceFile)}
              className={styles.actionBtn}
            >
              {tr(language, "Căn chỉnh vùng cắt", "Adjust crop")}
            </button>
          )}
          {croppedFile && (
            <button
              type="button"
              onClick={clearSelection}
              className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
            >
              {tr(language, "Hủy ảnh mới", "Cancel new image")}
            </button>
          )}
        </div>
      )}

      <p className="text-xs leading-6 text-muted">
        {!enabled
          ? tr(language, "Ảnh bìa chưa được kích hoạt trên môi trường này. Bạn vẫn có thể cập nhật avatar và thông tin cá nhân.", "Cover images are not enabled in this environment. You can still update your avatar and profile details.")
          : croppedFile
            ? tr(language, "Ảnh bìa mới chưa được lưu. Bấm Lưu hồ sơ để áp dụng (bạn cũng có thể kéo thả ảnh khác trực tiếp lên banner).", "The new cover is not saved. Click Save profile to apply it (or drop another image onto the banner).")
            : tr(language, "JPG, PNG, WebP tối đa 5MB. Kéo thả trực tiếp vào khung ảnh hoặc bấm chọn ảnh để cắt theo tỷ lệ banner 3:1.", "JPG, PNG, WebP up to 5MB. Drop an image on the banner or choose one to crop at 3:1.")}
      </p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {currentUrl && enabled && (
        <label className="flex min-h-10 items-center gap-2 text-sm text-muted">
          <input
            name="removeCover"
            type="checkbox"
            checked={remove}
            onChange={(e) => {
              clearSelection();
              setRemove(e.currentTarget.checked);
            }}
          />
          {tr(language, "Gỡ ảnh bìa khi lưu", "Remove cover when saving")}
        </label>
      )}

      <ImageCropModal
        sourceFile={pendingSource}
        spec={cropSpec}
        onCancel={() => setPendingSource(null)}
        onConfirm={handleConfirmCrop}
      />
    </div>
  );
}

export function ProfileSaveButton() {
  const { pending } = useFormStatus();
  const language = useLanguage();
  return (
    <div>
      <button className={btnPrimary} disabled={pending}>
        {pending ? tr(language, "Đang lưu…", "Saving…") : tr(language, "Lưu hồ sơ", "Save profile")}
      </button>
      {pending && (
        <p role="status" className="mt-2 text-sm text-muted">
          {tr(language, "Đang lưu thông tin hồ sơ…", "Saving profile details…")}
        </p>
      )}
    </div>
  );
}
