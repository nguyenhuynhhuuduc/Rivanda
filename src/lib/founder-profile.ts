import { randomUUID } from "crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { UPLOAD_DIR } from "./uploads";

export const FOUNDER_DIR = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, "founder-profile");
export const FOUNDER_PROFILE_FILE = path.join(/*turbopackIgnore: true*/ FOUNDER_DIR, "profile.json");
export const FOUNDER_AVATAR_RE = /^[a-f0-9-]{36}\.webp$/;
export const MAX_FOUNDER_AVATAR_BYTES = 5 * 1024 * 1024;

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp"]);

export class FounderProfileError extends Error {}

export type FounderProfile = {
  displayName: string;
  avatarFile: string | null;
  updatedAt: string | null;
};

export const DEFAULT_FOUNDER_PROFILE: FounderProfile = {
  displayName: "HuuDuc Nguyen",
  avatarFile: null,
  updatedAt: null,
};

function detectImageMagic(buf: Buffer): "jpg" | "png" | "webp" | null {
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

export function sanitizeFounderName(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new FounderProfileError("Tên hiển thị không hợp lệ.");
  }
  const clean = raw.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 80) {
    throw new FounderProfileError("Tên hiển thị phải từ 1 đến 80 ký tự.");
  }
  return clean;
}

export function founderAvatarUrl(avatarFile: string | null): string | null {
  if (!avatarFile || !FOUNDER_AVATAR_RE.test(avatarFile)) return null;
  return `/api/founder/avatar/${avatarFile}`;
}

export async function getFounderProfile(): Promise<FounderProfile> {
  try {
    const raw = await readFile(FOUNDER_PROFILE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<FounderProfile>;
    const displayName =
      typeof parsed.displayName === "string" && parsed.displayName.trim().length > 0 && parsed.displayName.trim().length <= 80
        ? parsed.displayName.trim()
        : DEFAULT_FOUNDER_PROFILE.displayName;
    const avatarFile =
      typeof parsed.avatarFile === "string" && FOUNDER_AVATAR_RE.test(parsed.avatarFile)
        ? parsed.avatarFile
        : null;
    const updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
    return { displayName, avatarFile, updatedAt };
  } catch {
    return { ...DEFAULT_FOUNDER_PROFILE };
  }
}

/** Giải mã ảnh bằng sharp, loại bỏ EXIF và lưu WebP riêng cho thẻ Founder. */
export async function saveFounderAvatar(file: File): Promise<string> {
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_FOUNDER_AVATAR_BYTES) {
    throw new FounderProfileError("Ảnh đại diện phải là JPG, PNG hoặc WebP, tối đa 5MB.");
  }
  if (file.type && !ALLOWED_MIME.has(file.type.toLowerCase())) {
    throw new FounderProfileError("Chỉ hỗ trợ ảnh tĩnh JPG, PNG hoặc WebP (không nhận SVG).");
  }
  const rawName = (file.name || "").trim();
  if (rawName.includes(".")) {
    const ext = rawName.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXT.has(ext)) {
      throw new FounderProfileError("Đuôi tệp không hợp lệ. Chỉ nhận .jpg, .jpeg, .png hoặc .webp.");
    }
  }

  const source = Buffer.from(await file.arrayBuffer());
  if (!detectImageMagic(source)) {
    throw new FounderProfileError("Nội dung tệp không phải ảnh JPG, PNG hoặc WebP hợp lệ.");
  }

  let output: Buffer;
  try {
    const image = sharp(source, { limitInputPixels: 24_000_000, animated: false });
    const meta = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
      !meta.width ||
      !meta.height ||
      meta.width > 10000 ||
      meta.height > 10000 ||
      (meta.pages ?? 1) > 1
    ) {
      throw new Error("INVALID_IMAGE");
    }
    output = await image
      .rotate()
      .resize({ width: 960, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw new FounderProfileError("Không xử lý được ảnh. Hãy chọn ảnh tĩnh hợp lệ, tối đa 24 megapixel.");
  }

  await mkdir(FOUNDER_DIR, { recursive: true });
  const fileName = `${randomUUID()}.webp`;
  await writeFile(path.join(/*turbopackIgnore: true*/ FOUNDER_DIR, fileName), output, { flag: "wx" });
  return fileName;
}

export async function deleteFounderAvatarFile(file: string | null): Promise<void> {
  if (!file || !FOUNDER_AVATAR_RE.test(file)) return;
  try {
    await unlink(path.join(/*turbopackIgnore: true*/ FOUNDER_DIR, file));
  } catch {
    // Tệp đã không tồn tại thì bỏ qua
  }
}

export async function updateFounderProfile(input: {
  displayName?: string;
  newAvatarFile?: string | null;
  removeAvatar?: boolean;
}): Promise<FounderProfile> {
  const current = await getFounderProfile();
  const displayName =
    input.displayName !== undefined ? sanitizeFounderName(input.displayName) : current.displayName;

  let nextAvatar = current.avatarFile;
  if (input.newAvatarFile) {
    if (!FOUNDER_AVATAR_RE.test(input.newAvatarFile)) {
      throw new FounderProfileError("Tên tệp ảnh đại diện không hợp lệ.");
    }
    nextAvatar = input.newAvatarFile;
  } else if (input.removeAvatar) {
    nextAvatar = null;
  }

  const next: FounderProfile = {
    displayName,
    avatarFile: nextAvatar,
    updatedAt: new Date().toISOString(),
  };

  await mkdir(FOUNDER_DIR, { recursive: true });
  const tmpPath = path.join(/*turbopackIgnore: true*/ FOUNDER_DIR, `profile.${randomUUID()}.tmp`);
  await writeFile(tmpPath, JSON.stringify(next, null, 2), "utf8");
  await rename(tmpPath, FOUNDER_PROFILE_FILE);

  // Chỉ xóa ảnh cũ sau khi profile.json đã ghi thành công
  if (current.avatarFile && current.avatarFile !== nextAvatar) {
    await deleteFounderAvatarFile(current.avatarFile);
  }

  return next;
}
