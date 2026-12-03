import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { RowDataPacket } from "mysql2";
import sharp from "sharp";
import { pool } from "./db";
import { can, type Role } from "./permissions";
import { UPLOAD_DIR } from "./uploads";

export const EDITOR_IMAGE_DIR = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, "editor-images");
export const EDITOR_IMAGE_NAME_RE = /^[a-f0-9-]{36}\.webp$/;
export const MAX_EDITOR_IMAGE_BYTES = 5 * 1024 * 1024;

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp"]);
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MEMBER_MAX_UPLOADS_PER_WINDOW = 20;

export class EditorImageError extends Error {}

export type EditorImageScope = "post" | "blog";
export type EditorImageMeta = {
  uploaderId: string;
  scope: EditorImageScope;
  createdAt: string;
};

type RateBucket = { windowStart: number; hits: number };
const rateBuckets = new Map<string, RateBucket>();

export function checkEditorImageRateLimit(userId: string, role: Role): void {
  if (role === "admin") return;
  const now = Date.now();
  const windowStart = Math.floor(now / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const current = rateBuckets.get(userId);
  if (!current || current.windowStart !== windowStart) {
    rateBuckets.set(userId, { windowStart, hits: 1 });
    return;
  }
  if (current.hits >= MEMBER_MAX_UPLOADS_PER_WINDOW) {
    throw new EditorImageError("Bạn đã tải lên quá nhiều ảnh trong thời gian ngắn. Hãy thử lại sau ít phút.");
  }
  current.hits += 1;
}

function detectStaticImageMagic(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    buf.length > 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

/**
 * Kiểm tra chặt MIME, đuôi file, magic bytes, giải mã bằng sharp và chuyển về WebP không EXIF.
 * Ảnh inline lưu độc lập trong uploads/editor-images/, không dùng chung tên với ảnh bìa.
 */
export async function saveEditorImage(
  file: File,
  meta: { uploaderId: string; scope: EditorImageScope }
): Promise<{ file: string; url: string; width: number; height: number }> {
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_EDITOR_IMAGE_BYTES) {
    throw new EditorImageError("Ảnh nội dung phải có dung lượng từ 1 byte đến tối đa 5MB.");
  }

  if (file.type && !ALLOWED_MIME.has(file.type.toLowerCase())) {
    throw new EditorImageError("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP (không cho phép SVG hoặc định dạng khác).");
  }

  const rawName = (file.name || "").trim();
  if (rawName.includes(".")) {
    const ext = rawName.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXT.has(ext)) {
      throw new EditorImageError("Phần mở rộng file không hợp lệ. Chỉ nhận .jpg, .jpeg, .png hoặc .webp.");
    }
  }

  const source = Buffer.from(await file.arrayBuffer());
  if (!detectStaticImageMagic(source)) {
    throw new EditorImageError("Nội dung file không phải ảnh JPG, PNG hoặc WebP hợp lệ.");
  }

  let output: Buffer;
  let outWidth = 0;
  let outHeight = 0;
  try {
    const image = sharp(source, { limitInputPixels: 24_000_000, animated: false });
    const info = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(info.format ?? "") ||
      !info.width ||
      !info.height ||
      info.width > 10000 ||
      info.height > 10000 ||
      (info.pages ?? 1) > 1
    ) {
      throw new Error("INVALID_IMAGE");
    }
    const processed = await image
      .rotate()
      .resize({ width: 1800, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
    output = processed.data;
    outWidth = processed.info.width;
    outHeight = processed.info.height;
  } catch {
    throw new EditorImageError("Không xử lý được ảnh. Hãy chọn ảnh tĩnh JPG/PNG/WebP hợp lệ, tối đa 24 megapixel.");
  }

  await mkdir(EDITOR_IMAGE_DIR, { recursive: true });
  const fileName = `${randomUUID()}.webp`;
  const filePath = path.join(/*turbopackIgnore: true*/ EDITOR_IMAGE_DIR, fileName);
  await writeFile(filePath, output, { flag: "wx" });

  const sidecar: EditorImageMeta = {
    uploaderId: meta.uploaderId,
    scope: meta.scope,
    createdAt: new Date().toISOString(),
  };
  await writeFile(`${filePath}.meta.json`, JSON.stringify(sidecar), { flag: "wx" });

  return {
    file: fileName,
    url: `/api/editor/images/${fileName}`,
    width: outWidth,
    height: outHeight,
  };
}

export async function readEditorImageMeta(file: string): Promise<EditorImageMeta | null> {
  if (!EDITOR_IMAGE_NAME_RE.test(file)) return null;
  try {
    const raw = await readFile(path.join(/*turbopackIgnore: true*/ EDITOR_IMAGE_DIR, `${file}.meta.json`), "utf8");
    const parsed = JSON.parse(raw) as Partial<EditorImageMeta>;
    if (typeof parsed.uploaderId !== "string" || (parsed.scope !== "post" && parsed.scope !== "blog")) return null;
    return {
      uploaderId: parsed.uploaderId,
      scope: parsed.scope,
      createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : "",
    };
  } catch {
    return null;
  }
}

type Viewer = { id: string; role: Role } | null;

/**
 * Kiểm tra quyền đọc ảnh nội dung:
 * - Nếu đã nằm trong bài Blog công khai -> cho phép công khai.
 * - Nếu nằm trong bài Cyber Lab công khai -> yêu cầu đã đăng nhập.
 * - Nếu nằm trong bài nháp/chờ duyệt/ẩn hoặc chưa lưu bài -> chỉ tác giả hoặc người có quyền content.manage.
 */
export async function editorImageAccess(
  file: string,
  viewer: Viewer
): Promise<{ allowed: boolean; isPublic: boolean }> {
  if (!EDITOR_IMAGE_NAME_RE.test(file)) return { allowed: false, isPublic: false };

  const needle = `%/api/editor/images/${file}%`;
  let rows: RowDataPacket[] = [];
  try {
    const [result] = await pool.query<RowDataPacket[]>(
      `SELECT p.type, p.status, p.author_id, b.post_id AS has_detail, b.workflow_state, b.deleted_at
         FROM posts p
         LEFT JOIN blog_post_details b ON b.post_id = p.id
        WHERE p.content LIKE ?
        LIMIT 8`,
      [needle]
    );
    rows = result;
  } catch {
    // Fallback nếu môi trường chưa có bảng blog_post_details (chỉ đọc bảng posts).
    const [result] = await pool.query<RowDataPacket[]>(
      `SELECT p.type, p.status, p.author_id, NULL AS has_detail, NULL AS workflow_state, NULL AS deleted_at
         FROM posts p
        WHERE p.content LIKE ?
        LIMIT 8`,
      [needle]
    );
    rows = result;
  }

  const isManager = Boolean(viewer && can(viewer.role, "content.manage"));

  if (rows.length > 0) {
    for (const r of rows) {
      const blogPublished =
        r.type === "blog" &&
        r.status === "published" &&
        (!r.has_detail || (r.workflow_state === "published" && !r.deleted_at));
      if (blogPublished) return { allowed: true, isPublic: true };
    }

    for (const r of rows) {
      if (r.type === "hacking" && r.status === "published" && viewer) {
        return { allowed: true, isPublic: false };
      }
      if (isManager) {
        return { allowed: true, isPublic: false };
      }
      if (r.type === "blog" && viewer && r.author_id === viewer.id) {
        return { allowed: true, isPublic: false };
      }
    }
    return { allowed: false, isPublic: false };
  }

  // Ảnh mới tải lên trong trình soạn thảo nhưng bài chưa lưu vào DB
  const meta = await readEditorImageMeta(file);
  if (!meta) return { allowed: isManager, isPublic: false };
  if (viewer && (viewer.id === meta.uploaderId || isManager)) {
    return { allowed: true, isPublic: false };
  }
  return { allowed: false, isPublic: false };
}
