"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  savePostAction,
  type ActionState,
  type SavedPostResult,
} from "@/app/(light)/discovery/community-actions";
import { btnOutline, btnPrimary, inputCls } from "@/components/ui/kit";
import { ImageDropZone } from "@/components/upload/ImageDropZone";
import uploadStyles from "@/components/upload/ImageUpload.module.css";
import type { Kind, Post, Topic } from "@/lib/discovery-community/model";
import type { StorageUsageData } from "./StorageMeterView";
import { DiscoveryIcon, PostStateNotice } from "./DiscoveryUI";
import styles from "./Discovery.module.css";
import type { Language } from "@/lib/i18n";
import { localizeMessage, tr } from "@/lib/i18n";

const MAX_IMAGES = 8;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_BYTES = 40 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

type SelectedPhoto = {
  id: string;
  file: File;
  previewUrl: string;
};

function syncFilesToInput(input: HTMLInputElement | null, items: SelectedPhoto[]) {
  if (!input || typeof DataTransfer === "undefined") return;
  try {
    const dt = new DataTransfer();
    for (const item of items) dt.items.add(item.file);
    input.files = dt.files;
  } catch {
    // Một số môi trường kiểm thử/trình duyệt cũ không cho gán DataTransfer
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function Composer({
  topics,
  post,
  variant = "page",
  usage,
  topSlot,
  onDirtyChange,
  onPendingChange,
  onSaved,
  language = "vi",
}: {
  topics: Topic[];
  post?: Post;
  variant?: "page" | "modal";
  usage?: StorageUsageData;
  topSlot?: React.ReactNode;
  onDirtyChange?: (dirty: boolean) => void;
  onPendingChange?: (pending: boolean) => void;
  onSaved?: (saved: SavedPostResult) => void;
  language?: Language;
}) {
  const locale = language;
  const [state, action, pending] = useActionState<ActionState, FormData>(savePostAction, {});
  const [kind, setKind] = useState<Kind>(post?.kind ?? "status");
  const [topicId, setTopicId] = useState<string>(post?.topic?.id ?? "");
  const [title, setTitle] = useState<string>(post?.title ?? "");
  const [body, setBody] = useState<string>(post?.body ?? "");
  const [tags, setTags] = useState<string>(post?.tags.join(" ") ?? "");
  const [visibility, setVisibility] = useState<"public" | "private">(
    post?.visibility ?? "public"
  );
  const [keptIds, setKeptIds] = useState<string[]>(() => post?.media.map((m) => m.id) ?? []);
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedPhoto[]>([]);
  const [clientImageError, setClientImageError] = useState<string>("");
  const [activeIntent, setActiveIntent] = useState<"publish" | "draft" | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<SelectedPhoto | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const selectedPhotosRef = useRef<SelectedPhoto[]>([]);
  const handledSavedIdRef = useRef<string | null>(null);

  selectedPhotosRef.current = selectedPhotos;

  // Dọn dẹp object URL khi unmount
  useEffect(() => {
    return () => {
      for (const item of selectedPhotosRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  // Đóng lightbox xem phóng to bằng phím ESC (chặn lan ra Modal cha)
  useEffect(() => {
    if (!lightboxPhoto) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        setLightboxPhoto(null);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [lightboxPhoto]);

  // Giữ nguyên ảnh đã chọn trong <input type="file"> sau khi action trả lỗi (tránh React reset input file)
  useEffect(() => {
    if (!pending) {
      setActiveIntent(null);
      if (state.error && selectedPhotosRef.current.length > 0) {
        syncFilesToInput(fileInputRef.current, selectedPhotosRef.current);
      }
    }
  }, [pending, state.error]);

  // Thông báo trạng thái đang tải cho Modal (chặn đóng khi đang upload/gửi bài)
  useEffect(() => {
    onPendingChange?.(pending);
  }, [pending, onPendingChange]);

  // Báo thành công về Modal khi lưu/đăng thành công ở chế độ modal
  useEffect(() => {
    if (variant === "modal" && state.saved && handledSavedIdRef.current !== state.saved.id) {
      handledSavedIdRef.current = state.saved.id;
      onSaved?.(state.saved);
    }
  }, [variant, state.saved, onSaved]);

  const parsedTags = useMemo(
    () =>
      tags
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean),
    [tags]
  );

  const hasOverlongTag = parsedTags.some((t) => t.length > 30);
  const tooManyTags = parsedTags.length > 8;

  const isDirty = useMemo(() => {
    const initialKind = post?.kind ?? "status";
    const initialTopic = post?.topic?.id ?? "";
    const initialTitle = post?.title ?? "";
    const initialBody = post?.body ?? "";
    const initialTags = post?.tags.join(" ") ?? "";
    const initialVis = post?.visibility ?? "public";
    const initialKeepCount = post?.media.length ?? 0;

    return (
      kind !== initialKind ||
      topicId !== initialTopic ||
      title.trim() !== initialTitle.trim() ||
      body.trim() !== initialBody.trim() ||
      tags.trim() !== initialTags.trim() ||
      visibility !== initialVis ||
      keptIds.length !== initialKeepCount ||
      selectedPhotos.length > 0
    );
  }, [kind, topicId, title, body, tags, visibility, keptIds.length, selectedPhotos.length, post]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const maxNewAllowed = Math.max(0, MAX_IMAGES - keptIds.length);
  const selectedTotalBytes = selectedPhotos.reduce((sum, item) => sum + item.file.size, 0);
  const remainingQuotaBytes = usage ? Math.max(0, usage.limit - usage.used) : null;
  const likelyOverQuota =
    remainingQuotaBytes !== null && selectedTotalBytes > remainingQuotaBytes;

  function handleIncomingImages(incoming: File[]) {
    if (!incoming.length) return;

    const errors: string[] = [];
    const next = [...selectedPhotos];

    for (const file of incoming) {
      if (next.length >= maxNewAllowed) {
        errors.push(tr(locale, `Tối đa ${MAX_IMAGES} ảnh cho một bài viết.`, `A post can contain up to ${MAX_IMAGES} images.`));
        break;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        errors.push(`${file.name}: ${tr(locale, "chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.", "only JPG, PNG or WebP images are supported.")}`);
        continue;
      }
      if (file.size < 1 || file.size > MAX_FILE_BYTES) {
        errors.push(`${file.name}: ${tr(locale, "mỗi ảnh tối đa 5MB.", "each image must be no larger than 5MB.")}`);
        continue;
      }
      const nextBytes = next.reduce((s, p) => s + p.file.size, 0) + file.size;
      if (nextBytes > MAX_BATCH_BYTES) {
        errors.push(tr(locale, "Tổng dung lượng ảnh mỗi lần gửi tối đa 40MB.", "The total image size per upload is limited to 40MB."));
        break;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setSelectedPhotos(next);
    setClientImageError(errors.join(" "));
    syncFilesToInput(fileInputRef.current, next);
  }

  function handleReplacePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    const targetId = replaceTargetId;
    setReplaceTargetId(null);
    if (!file || !targetId) return;

    if (!ALLOWED_MIME.has(file.type)) {
      setClientImageError(`${file.name}: ${tr(locale, "chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.", "only JPG, PNG or WebP images are supported.")}`);
      return;
    }
    if (file.size < 1 || file.size > MAX_FILE_BYTES) {
      setClientImageError(`${file.name}: ${tr(locale, "mỗi ảnh tối đa 5MB.", "each image must be no larger than 5MB.")}`);
      return;
    }
    const othersBytes = selectedPhotos
      .filter((p) => p.id !== targetId)
      .reduce((sum, p) => sum + p.file.size, 0);
    if (othersBytes + file.size > MAX_BATCH_BYTES) {
      setClientImageError(tr(locale, "Tổng dung lượng ảnh mỗi lần gửi tối đa 40MB.", "The total image size per upload is limited to 40MB."));
      return;
    }

    const old = selectedPhotos.find((p) => p.id === targetId);
    if (old) URL.revokeObjectURL(old.previewUrl);

    const next = selectedPhotos.map((p) =>
      p.id === targetId
        ? { id: targetId, file, previewUrl: URL.createObjectURL(file) }
        : p
    );
    setSelectedPhotos(next);
    setClientImageError("");
    syncFilesToInput(fileInputRef.current, next);
  }

  function handleRemoveSelectedPhoto(photoId: string) {
    const target = selectedPhotos.find((p) => p.id === photoId);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
      if (lightboxPhoto?.id === photoId) setLightboxPhoto(null);
    }
    const next = selectedPhotos.filter((p) => p.id !== photoId);
    setSelectedPhotos(next);
    setClientImageError("");
    syncFilesToInput(fileInputRef.current, next);
  }

  function handleClearAllSelectedPhotos() {
    for (const p of selectedPhotos) URL.revokeObjectURL(p.previewUrl);
    setSelectedPhotos([]);
    setLightboxPhoto(null);
    setClientImageError("");
    syncFilesToInput(fileInputRef.current, []);
  }

  function toggleKeepExisting(mediaId: string, checked: boolean) {
    setKeptIds((prev) =>
      checked ? (prev.includes(mediaId) ? prev : [...prev, mediaId]) : prev.filter((id) => id !== mediaId)
    );
  }

  const fieldsContent = (
    <>
      {variant === "page" && (
        <div className={styles.editorIntro}>
          <div className={`${styles.emptyIcon} !m-0 !h-11 !w-11`}>
            <DiscoveryIcon name="edit" />
          </div>
          <div>
            <p className="text-sm font-semibold">{tr(locale, "Chia sẻ theo cách của bạn", "Share it your way")}</p>
            <p className={styles.small}>
              {tr(locale, "Viết một status, kể câu chuyện hoặc thêm những khoảnh khắc.", "Write a status, tell a story or add a moment.")}
            </p>
          </div>
        </div>
      )}

      {topSlot}

      {variant === "modal" && <input type="hidden" name="mode" value="modal" />}
      {post && (
        <>
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="revision" value={post.revision} />
        </>
      )}

      <fieldset disabled={pending} className="space-y-5 disabled:opacity-65">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`composer-kind-${variant}`} className={styles.fieldLabel}>
              {tr(locale, "Loại chia sẻ", "Post type")}
            </label>
            <select
              id={`composer-kind-${variant}`}
              name="kind"
              className={styles.searchSelect}
              value={kind}
              onChange={(e) => setKind(e.target.value as Kind)}
            >
              <option value="status">{tr(locale, "Status · tối đa 1.000 ký tự", "Status · up to 1,000 characters")}</option>
              <option value="article">{tr(locale, "Bài viết", "Article")}</option>
              <option value="photos">{tr(locale, "Bộ ảnh", "Photo set")}</option>
            </select>
          </div>

          <div>
            <label htmlFor={`composer-topic-${variant}`} className={styles.fieldLabel}>
              {tr(locale, "Chủ đề", "Topic")}
            </label>
            <select
              id={`composer-topic-${variant}`}
              name="topicId"
              className={styles.searchSelect}
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
            >
              <option value="">{tr(locale, "Không chọn chủ đề", "No topic")}</option>
              {topics.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`composer-title-${variant}`} className={styles.fieldLabel}>
            {tr(locale, "Tiêu đề", "Title")} {kind === "article" ? tr(locale, "(cần có khi đăng bài)", "(required to publish)") : tr(locale, "(tùy chọn)", "(optional)")}
          </label>
          <input
            id={`composer-title-${variant}`}
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            className={inputCls}
            placeholder={
              kind === "article" ? tr(locale, "Nhập tiêu đề bài viết…", "Enter an article title…") : tr(locale, "Đặt tiêu đề ngắn nếu muốn…", "Add a short title if you like…")
            }
          />
        </div>

        <div>
          <label htmlFor={`composer-body-${variant}`} className={styles.fieldLabel}>
            {tr(locale, "Nội dung", "Content")}
          </label>
          <textarea
            id={`composer-body-${variant}`}
            name="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={kind === "status" ? 1000 : 100000}
            rows={kind === "article" ? (variant === "modal" ? 9 : 14) : variant === "modal" ? 5 : 7}
            className={`${inputCls} resize-y`}
            placeholder={tr(locale, "Chia sẻ một điều bạn quan tâm…", "Share something you care about…")}
          />
          <span className="mt-1.5 block text-xs text-muted">
            {body.length.toLocaleString(locale === "en" ? "en-US" : "vi-VN")} {tr(locale, "ký tự", "characters")}
            {kind === "status" ? " / 1,000" : ""} · {tr(locale, "Bài viết hỗ trợ Markdown an toàn, không hỗ trợ HTML.", "Posts support safe Markdown; HTML is not supported.")}
          </span>
        </div>

        <div>
          <label htmlFor={`composer-tags-${variant}`} className={styles.fieldLabel}>
            Hashtag
          </label>
          <input
            id={`composer-tags-${variant}`}
            name="tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            maxLength={255}
            className={inputCls}
            placeholder="dulich cuocsong"
          />
          <span
            className={`mt-1.5 block text-xs ${
              tooManyTags || hasOverlongTag ? "text-danger" : "text-muted"
            }`}
          >
            {parsedTags.length > 0 ? `${parsedTags.length}/8 hashtag · ` : ""}
            {tr(locale, "Tối đa 8 hashtag, mỗi tag 30 ký tự; cách nhau bằng dấu cách hoặc dấu phẩy.", "Up to 8 hashtags, 30 characters each; separate with spaces or commas.")}
          </span>
        </div>

        {post && post.media.length > 0 && (
          <fieldset>
            <legend className="mb-3 text-sm font-medium">
              {tr(locale, "Ảnh hiện có · bỏ chọn để gỡ khỏi bài", "Existing photos · uncheck to remove")}
            </legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {post.media.map((m) => (
                <label className="min-w-0" key={m.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/discovery/media/${m.id}?size=thumb`}
                    alt={tr(locale, "Ảnh hiện có", "Existing photo")}
                    className="mb-2 aspect-square w-full rounded-lg object-cover"
                  />
                  <span className="flex items-center gap-2 text-sm">
                    <input
                      name="keep"
                      value={m.id}
                      type="checkbox"
                      checked={keptIds.includes(m.id)}
                      onChange={(e) => toggleKeepExisting(m.id, e.target.checked)}
                    />
                    {tr(locale, "Giữ ảnh", "Keep photo")}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`composer-images-${variant}`} className={`${styles.fieldLabel} !mb-0`}>
              {tr(locale, "Hình ảnh", "Images")} ({keptIds.length + selectedPhotos.length}/{MAX_IMAGES})
            </label>
            {selectedPhotos.length > 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={handleClearAllSelectedPhotos}
                className="text-xs font-medium text-danger hover:underline"
              >
                {tr(locale, "Xóa tất cả ảnh mới", "Remove all new photos")} ({selectedPhotos.length})
              </button>
            )}
          </div>

          {/* Input thật gửi lên Server Action savePostAction */}
          <input
            ref={fileInputRef}
            name="images"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={pending}
            onChange={handleReplacePhoto}
            className="sr-only"
          />

          <ImageDropZone
            id={`composer-images-${variant}`}
            multiple
            compact={selectedPhotos.length > 0}
            disabled={pending || selectedPhotos.length >= maxNewAllowed}
            title={
              selectedPhotos.length >= maxNewAllowed
                ? tr(locale, `Đã đạt tối đa ${MAX_IMAGES} ảnh cho bài viết`, `You have reached the ${MAX_IMAGES}-image limit`)
                : selectedPhotos.length > 0
                  ? tr(locale, `Kéo thả hoặc chọn thêm ảnh (còn ${maxNewAllowed - selectedPhotos.length} chỗ)`, `Drop or choose more images (${maxNewAllowed - selectedPhotos.length} remaining)`)
                  : tr(locale, `Kéo thả nhiều ảnh vào đây (tối đa ${MAX_IMAGES} ảnh/bài)`, `Drop multiple images here (up to ${MAX_IMAGES} per post)`)
            }
            subtitle={tr(locale, "JPG, PNG, WebP tĩnh · mỗi ảnh ≤5MB và ≤16 triệu pixel.", "JPG, PNG or static WebP · each ≤5MB and ≤16MP.")}
            buttonLabel={selectedPhotos.length > 0 ? tr(locale, "Thêm ảnh khác", "Add more images") : tr(locale, "Chọn ảnh từ thiết bị", "Choose from device")}
            onFiles={handleIncomingImages}
          />

          {selectedPhotos.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              {tr(locale, "Đã chọn", "Selected")} {selectedPhotos.length} {tr(locale, "ảnh mới", "new images")} ({formatFileSize(selectedTotalBytes)}). {tr(locale, "Nhấn vào ảnh để xem lớn, hoặc dùng nút thay thế / xóa trên từng ảnh.", "Open an image to preview it, or replace/remove it with the controls.")}
            </p>
          )}

          {clientImageError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {clientImageError}
            </p>
          )}
          {likelyOverQuota && (
            <p role="alert" className="mt-2 text-xs text-warning">
              {tr(locale, `Dung lượng ảnh vừa chọn (${formatFileSize(selectedTotalBytes)}) lớn hơn dung lượng còn lại — hệ thống sẽ kiểm tra lại sau khi nén WebP trên server.`, `The selected images (${formatFileSize(selectedTotalBytes)}) exceed your remaining quota; the server will check again after WebP compression.`)}
            </p>
          )}

          {selectedPhotos.length > 0 && (
            <div className={styles.previewGrid} aria-label={tr(locale, "Ảnh xem trước", "Image previews")}>
              {selectedPhotos.map((item) => (
                <div key={item.id} className={styles.previewItem}>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(item)}
                    aria-label={`Xem lớn ảnh ${item.file.name}`}
                    className="block h-full w-full"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.previewUrl} alt={item.file.name} />
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setReplaceTargetId(item.id);
                      replaceInputRef.current?.click();
                    }}
                    title="Thay thế ảnh này"
                    aria-label={`Thay thế ảnh ${item.file.name}`}
                    className={styles.previewReplace}
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => handleRemoveSelectedPhoto(item.id)}
                    title="Xóa ảnh này"
                    aria-label={`Xóa ảnh ${item.file.name}`}
                    className={styles.previewRemove}
                  >
                    ×
                  </button>
                  <span className={styles.previewMeta}>{formatFileSize(item.file.size)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <label htmlFor={`composer-visibility-${variant}`} className={styles.fieldLabel}>
            {tr(locale, "Ai có thể xem khi bài được xuất bản?", "Who can see this when it is published?")}
          </label>
          <select
            id={`composer-visibility-${variant}`}
            name="visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as "public" | "private")}
            className={styles.searchSelect}
          >
            <option value="public">{tr(locale, "Công khai · Mọi người", "Public · Everyone")}</option>
            <option value="private">{tr(locale, "Riêng tư · Chỉ mình tôi", "Private · Only me")}</option>
          </select>
          <span className="mt-1.5 block text-xs leading-6 text-muted">
            {tr(locale, "Bản nháp và bài chờ duyệt chưa xuất hiện công khai, kể cả khi chọn Công khai. Admin có thể xem nội dung để kiểm duyệt.", "Drafts and pending posts stay private even when Public is selected. Admins can review the content.")}
          </span>
        </div>
      </fieldset>

      {state.error && (
        <p role="alert" className={styles.error}>
          {localizeMessage(locale, state.error)}
        </p>
      )}
      {post && <PostStateNotice language={locale} status={post.status} visibility={post.visibility} />}
      <p className="text-xs leading-6 text-muted">
        {tr(locale, "Nội dung có thể được Admin ẩn hoặc yêu cầu duyệt lại. Không đăng thông tin nhạy cảm hay nội dung vi phạm.", "Content may be hidden or sent back for review. Do not post sensitive or abusive content.")}
      </p>
    </>
  );

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        name="intent"
        value="publish"
        disabled={pending}
        onClick={() => setActiveIntent("publish")}
        className={btnPrimary}
      >
        {pending && activeIntent === "publish" ? (
          <>
            <span className={styles.btnSpinner} aria-hidden="true" />
            {tr(locale, "Đang đăng bài…", "Publishing…")}
          </>
        ) : (
          tr(locale, "Đăng bài", "Publish")
        )}
      </button>
      <button
        type="submit"
        name="intent"
        value="draft"
        disabled={pending}
        onClick={() => setActiveIntent("draft")}
        className={btnOutline}
      >
        {pending && activeIntent === "draft" ? (
          <>
            <span className={styles.btnSpinner} aria-hidden="true" />
            {tr(locale, "Đang lưu nháp…", "Saving draft…")}
          </>
        ) : (
          tr(locale, "Lưu nháp", "Save draft")
        )}
      </button>
      {pending && (
        <span className="text-xs text-muted" aria-live="polite">
          {tr(locale, "Đang tải lên và xử lý, vui lòng không đóng cửa sổ…", "Uploading and processing; please keep this window open…")}
        </span>
      )}
    </div>
  );

  const lightbox =
    lightboxPhoto && typeof document !== "undefined"
      ? createPortal(
          <div
            className={uploadStyles.lightboxBackdrop}
            role="dialog"
            aria-modal="true"
            aria-label={`Xem trước ảnh ${lightboxPhoto.file.name}`}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setLightboxPhoto(null);
            }}
          >
            <div className={uploadStyles.lightboxInner}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.previewUrl}
                alt={lightboxPhoto.file.name}
                className={uploadStyles.lightboxImg}
              />
              <div className="flex items-center gap-3 text-xs text-white/90">
                <span className="max-w-[260px] truncate">{lightboxPhoto.file.name}</span>
                <span>· {formatFileSize(lightboxPhoto.file.size)}</span>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className={uploadStyles.coverOverlayBtn}
                >
                  {tr(locale, "Đóng", "Close")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === "modal") {
    return (
      <>
        <form action={action} className={styles.modalForm}>
          <div className={styles.modalBody}>{fieldsContent}</div>
          <div className={styles.modalFooter}>{actionButtons}</div>
        </form>
        {lightbox}
      </>
    );
  }

  return (
    <>
      <form action={action} className={`${styles.scope} ${styles.editor} space-y-6 sm:p-8`}>
        {fieldsContent}
        {actionButtons}
      </form>
      {lightbox}
    </>
  );
}
