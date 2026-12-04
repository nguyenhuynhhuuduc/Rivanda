"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { btnOutline, btnPrimary, Container, inputCls } from "@/components/ui/kit";
import { ImageCropModal, type CropSpec } from "@/components/upload/ImageCropModal";
import { FounderIdCard } from "./FounderIdCard";
import styles from "./FounderPage.module.css";
import type { Language } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

const MAX_SOURCE_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const FOUNDER_PORTRAIT_CROP_SPEC: CropSpec = {
  title: "Chỉnh sửa ảnh thẻ Founder",
  shape: "rect",
  aspect: 4 / 3.9,
  outputWidth: 800,
  outputHeight: 780,
  maxBytes: 5 * 1024 * 1024,
  fileNamePrefix: "founder-avatar",
};

type Props = {
  initialDisplayName: string;
  initialAvatarUrl: string | null;
  siteName: string;
  isAdmin: boolean;
  language?: Language;
};

export function FounderInteractiveHero({
  initialDisplayName,
  initialAvatarUrl,
  siteName,
  isAdmin,
  language = "vi",
}: Props) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [editorOpen, setEditorOpen] = useState(false);

  // State cho form chỉnh sửa chỉ dành cho Admin
  const [draftName, setDraftName] = useState(initialDisplayName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [lastSourceFile, setLastSourceFile] = useState<File | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [loadingCropSource, setLoadingCropSource] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialAvatarUrl);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(removeAvatar ? null : avatarUrl);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile, removeAvatar, avatarUrl]);

  function openEditor() {
    setDraftName(displayName);
    setSelectedFile(null);
    setLastSourceFile(null);
    setPendingCropFile(null);
    setRemoveAvatar(false);
    setFeedback(null);
    setEditorOpen(true);
  }

  function closeEditor() {
    setPendingCropFile(null);
    setSelectedFile(null);
    setLastSourceFile(null);
    setRemoveAvatar(false);
    setFeedback(null);
    setEditorOpen(false);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.currentTarget.value = "";
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setFeedback({ kind: "err", text: tr(language, "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.", "Only JPG, PNG or WebP images are supported.") });
      return;
    }
    if (file.size < 1 || file.size > MAX_SOURCE_IMAGE_BYTES) {
      setFeedback({ kind: "err", text: tr(language, "Ảnh nguồn vượt quá dung lượng tối đa 15MB trước khi cắt.", "The source image must be 15MB or smaller before cropping.") });
      return;
    }
    setFeedback(null);
    setPendingCropFile(file);
  }

  function handleConfirmCrop(croppedFile: File) {
    setSelectedFile(croppedFile);
    if (pendingCropFile) {
      setLastSourceFile(pendingCropFile);
    }
    setPendingCropFile(null);
    setRemoveAvatar(false);
    setFeedback(null);
  }

  async function handleEditCurrentImage() {
    if (loadingCropSource || saving) return;
    setFeedback(null);
    if (lastSourceFile) {
      setPendingCropFile(lastSourceFile);
      return;
    }
    if (!avatarUrl || removeAvatar) return;

    setLoadingCropSource(true);
    try {
      const res = await fetch(avatarUrl);
      if (!res.ok) throw new Error("load");
      const blob = await res.blob();
      const mime = ALLOWED_IMAGE_TYPES.has(blob.type) ? blob.type : "image/webp";
      const ext = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp";
      const existingFile = new File([blob], `founder-current.${ext}`, { type: mime });
      setLastSourceFile(existingFile);
      setPendingCropFile(existingFile);
    } catch {
      setFeedback({ kind: "err", text: tr(language, "Không thể mở ảnh hiện tại để chỉnh sửa. Hãy chọn ảnh từ thiết bị.", "We could not open the current image. Choose an image from your device.") });
    } finally {
      setLoadingCropSource(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName || cleanName.length > 80) {
      setFeedback({ kind: "err", text: tr(language, "Tên hiển thị phải từ 1 đến 80 ký tự.", "Display name must be between 1 and 80 characters.") });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set("displayName", cleanName);
      if (selectedFile) {
        fd.set("avatar", selectedFile);
      } else if (removeAvatar) {
        fd.set("removeAvatar", "1");
      }

      const res = await fetch("/api/founder/profile", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        displayName?: string;
        avatarUrl?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ kind: "err", text: data.error || tr(language, "Không thể lưu thay đổi.", "Could not save changes.") });
        return;
      }

      const nextName = data.displayName ?? cleanName;
      const nextAvatar = data.avatarUrl ?? null;
      setDisplayName(nextName);
      setAvatarUrl(nextAvatar);
      setSelectedFile(null);
      setLastSourceFile(null);
      setPendingCropFile(null);
      setRemoveAvatar(false);
      setFeedback({ kind: "ok", text: tr(language, "Đã cập nhật tên và ảnh thẻ Founder.", "Founder name and portrait updated.") });
      router.refresh();
    } catch {
      setFeedback({ kind: "err", text: tr(language, "Lỗi kết nối khi lưu thay đổi.", "A connection error occurred while saving.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.heroSection}>
      <div className={styles.heroGridBg} aria-hidden="true" />

      <Container className="relative z-10 pt-0 pb-12 sm:pb-16 lg:pb-20">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:gap-10">
          {/* Cột trái: Giới thiệu Founder theo tinh thần editorial cao cấp */}
          <div className="rise min-w-0 pt-10 sm:pt-14 lg:pt-24">
            <div className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-surface/90 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-link shadow-xs">
              <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
              <span>Founder &amp; Administrator</span>
            </div>

            <h1 className="mt-5 break-words font-display text-4xl font-bold leading-[1.08] tracking-tight text-fg sm:text-5xl lg:text-6xl">
              {displayName}
            </h1>

            <div className={`${styles.roleRunnerWrap} mt-3`} data-role-runner="1">
              <p className={`${styles.roleRunnerText} font-serif text-lg text-link sm:text-xl md:text-2xl`}>
                Founder &amp; Administrator — {siteName}
              </p>
            </div>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              {tr(language, "Xây dựng, quản trị và phát triển các sản phẩm công nghệ; yêu thích Linux, nhiếp ảnh và khám phá những công nghệ mới.", "Building, running and growing technology products; passionate about Linux, photography and new technology.")}
            </p>

            {/* Khối Học vấn nổi bật lấy cảm hứng depth-card của mẫu nhưng theo bảng màu Rivanda */}
            <div className="mt-8 grid max-w-xl gap-3.5 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface/90 p-4 shadow-xs backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-gold/40 bg-gold/12 text-link" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                      <path d="M6 12v5c3 3 9 3 12 0v-5" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{tr(language, "Học vấn", "Education")}</p>
                    <p className="mt-0.5 text-sm font-semibold text-fg">Đại học Cần Thơ</p>
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-muted">{tr(language, "Đã tốt nghiệp chương trình đại học chính quy.", "Completed a full-time university degree.")}</p>
              </div>

              <div className="rounded-2xl border border-line bg-surface/90 p-4 shadow-xs backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-gold/40 bg-gold/12 text-link" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                      <rect x="3" y="4" width="18" height="12" rx="2" />
                      <path d="M8 20h8M12 16v4" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{tr(language, "Đơn vị đào tạo", "Institution")}</p>
                    <p className="mt-0.5 text-sm font-semibold text-fg">Trường CNTT &amp; Truyền thông</p>
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-muted">College of Information and Communication Technology.</p>
              </div>
            </div>

            {/* Nhóm nút hành động + nút chỉnh sửa chỉ hiển thị cho Admin */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#connect"
                className={`${styles.connectNeonBtn} inline-flex items-center justify-center gap-2 rounded-md px-6 py-3 text-sm font-semibold tracking-wide`}
              >
                Let&apos;s Connect
              </a>
              <a href="#skills" className={btnOutline}>
                {tr(language, "Khám phá kỹ năng", "Explore skills")}
              </a>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex items-center gap-2 rounded-md border border-gold/60 bg-gold/12 px-4 py-2.5 text-sm font-medium text-link transition hover:bg-gold/20"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  <span>{tr(language, "Chỉnh sửa ảnh & tên", "Edit portrait & name")}</span>
                </button>
              )}
            </div>

            {/* Bảng chỉnh sửa trực tiếp cho Admin (chỉ render khi isAdmin === true) */}
            {isAdmin && editorOpen && (
              <form
                onSubmit={handleSave}
                className="mt-6 max-w-xl space-y-4 rounded-2xl border border-gold/50 bg-surface p-5 shadow-md"
                aria-label={tr(language, "Chỉnh sửa thông tin thẻ Founder", "Edit Founder card")}
              >
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <p className="font-display text-lg font-bold text-fg">{tr(language, "Cập nhật thẻ Founder (Admin)", "Update Founder card (Admin)")}</p>
                  <button
                    type="button"
                    onClick={closeEditor}
                    className="rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:text-fg"
                  >
                    {tr(language, "Đóng", "Close")}
                  </button>
                </div>

                <div>
                  <label htmlFor="founder-name-input" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                    {tr(language, "Tên hiển thị", "Display name")}
                  </label>
                  <input
                    id="founder-name-input"
                    name="displayName"
                    type="text"
                    required
                    maxLength={80}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={tr(language, "Ví dụ: HuuDuc Nguyen", "Example: HuuDuc Nguyen")}
                    className={inputCls}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                      {tr(language, "Ảnh chân dung trên thẻ (JPG/PNG/WebP · cắt, zoom & xoay trước khi lưu)", "Card portrait (JPG/PNG/WebP · crop, zoom & rotate before saving)")}
                    </span>
                    {selectedFile && (
                      <span className="rounded-full border border-gold/45 bg-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-link">
                        {tr(language, "Đã chỉnh sửa · chưa lưu", "Edited · not saved")}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <div
                      className={`h-20 w-[82px] shrink-0 overflow-hidden rounded-lg border bg-card transition ${
                        selectedFile ? "border-gold ring-2 ring-gold/25" : "border-line"
                      }`}
                    >
                      {previewUrl && !removeAvatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewUrl} alt={tr(language, "Xem trước ảnh Founder", "Founder portrait preview")} className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-[11px] text-muted">{tr(language, "Trống", "Empty")}</div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                        aria-label={tr(language, "Tải ảnh chân dung Founder", "Upload Founder portrait")}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={btnOutline}
                      >
                        {previewUrl && !removeAvatar ? tr(language, "Đổi ảnh khác", "Choose another image") : tr(language, "Thêm ảnh đại diện", "Add portrait")}
                      </button>
                      {previewUrl && !removeAvatar && (
                        <button
                          type="button"
                          disabled={loadingCropSource || saving}
                          onClick={handleEditCurrentImage}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-gold/55 bg-gold/10 px-3.5 py-2.5 text-sm font-medium text-link transition hover:bg-gold/20 disabled:opacity-50"
                        >
                          {loadingCropSource ? tr(language, "Đang mở…", "Opening…") : tr(language, "Cắt / Xoay / Zoom", "Crop / Rotate / Zoom")}
                        </button>
                      )}
                      {selectedFile && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            setLastSourceFile(null);
                            setFeedback(null);
                          }}
                          className="rounded-md border border-line px-3 py-2 text-xs font-medium text-muted transition hover:border-fg/40 hover:text-fg"
                        >
                          {tr(language, "Hủy ảnh mới", "Cancel new image")}
                        </button>
                      )}
                      {(previewUrl || avatarUrl) && !removeAvatar && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            setLastSourceFile(null);
                            setPendingCropFile(null);
                            setRemoveAvatar(true);
                          }}
                          className="rounded-md border border-danger/40 px-3 py-2 text-xs font-medium text-danger transition hover:bg-danger/10"
                        >
                          {tr(language, "Gỡ ảnh", "Remove image")}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    {selectedFile
                      ? tr(language, "Ảnh đã cắt đang được xem trước trên thẻ. Nhấn Lưu thay đổi để áp dụng chính thức.", "The cropped image is previewed on the card. Save changes to apply it.")
                      : tr(language, "Chọn ảnh mới hoặc bấm Cắt / Xoay / Zoom để căn chỉnh trực tiếp trước khi lưu.", "Choose an image or use Crop / Rotate / Zoom to adjust it before saving.")}
                  </p>
                </div>

                {feedback && (
                  <p
                    role={feedback.kind === "err" ? "alert" : "status"}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
                      feedback.kind === "err"
                        ? "border border-danger/30 bg-danger/10 text-danger"
                        : "border border-success/30 bg-success/10 text-success"
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button type="submit" disabled={saving} className={btnPrimary}>
                    {saving ? tr(language, "Đang lưu...", "Saving...") : tr(language, "Lưu thay đổi", "Save changes")}
                  </button>
                  <button
                    type="button"
                    onClick={closeEditor}
                    className={btnOutline}
                  >
                    {tr(language, "Hủy", "Cancel")}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Cột phải: Thẻ nhân viên treo dây tương tác */}
          <div className="rise rise-2 flex justify-center">
            <FounderIdCard
              displayName={displayName}
              avatarUrl={editorOpen ? (removeAvatar ? null : previewUrl) : avatarUrl}
              siteName={siteName}
              isAdmin={isAdmin}
              onOpenAdminEdit={isAdmin ? openEditor : undefined}
              language={language}
            />
          </div>
        </div>
      </Container>

      {isAdmin && (
        <ImageCropModal
          sourceFile={pendingCropFile}
          spec={FOUNDER_PORTRAIT_CROP_SPEC}
          onCancel={() => setPendingCropFile(null)}
          onConfirm={handleConfirmCrop}
        />
      )}
    </section>
  );
}
