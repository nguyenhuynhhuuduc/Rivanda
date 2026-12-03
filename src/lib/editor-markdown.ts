/**
 * Chuyển đổi hai chiều an toàn giữa Markdown (định dạng lưu trữ trong posts.content)
 * và HTML trực quan dùng bên trong Rich Text Editor.
 * - Không bao giờ render HTML thô từ đầu vào (chống XSS).
 * - Hỗ trợ căn lề văn bản (:::align center|right|justify ... :::) độc lập từng block.
 * - Hỗ trợ ảnh inline kèm alt, caption, căn lề (left|center|right) và kích thước tùy chỉnh (px|%).
 * - Tương thích 100% với bài viết Posts & Blog Markdown cũ và extractToc().
 */

export type TextAlign = "left" | "center" | "right" | "justify";
export type ImageAlign = "left" | "center" | "right";

const TEXT_ALIGNS = new Set<TextAlign>(["left", "center", "right", "justify"]);
const IMAGE_ALIGNS = new Set<ImageAlign>(["left", "center", "right"]);

export function normalizeTextAlign(raw: string | null | undefined): TextAlign | null {
  const v = (raw ?? "").trim().toLowerCase() as TextAlign;
  return TEXT_ALIGNS.has(v) ? v : null;
}

export function normalizeImageAlign(raw: string | null | undefined): ImageAlign | null {
  const v = (raw ?? "").trim().toLowerCase() as ImageAlign;
  return IMAGE_ALIGNS.has(v) ? v : null;
}

/**
 * Kiểm tra và chuẩn hóa chiều rộng ảnh:
 * - Phần trăm: 10%..100%
 * - Pixel: 80px..1600px
 * Mọi chuỗi ngoài định dạng đều bị loại bỏ để tránh CSS injection.
 */
export function normalizeImageWidth(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().toLowerCase();
  const m = /^(\d{1,4})(px|%)$/.exec(v);
  if (!m) return null;
  const num = Number.parseInt(m[1], 10);
  const unit = m[2];
  if (unit === "%") {
    if (!Number.isSafeInteger(num) || num < 10 || num > 100) return null;
    return `${num}%`;
  }
  if (!Number.isSafeInteger(num) || num < 80 || num > 1600) return null;
  return `${num}px`;
}

export function parseImageAttrBlock(raw: string | null | undefined): { align: ImageAlign | null; width: string | null } {
  const out: { align: ImageAlign | null; width: string | null } = { align: null, width: null };
  if (!raw) return out;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return out;
  const body = trimmed.slice(1, -1).trim();
  if (!body) return out;
  for (const token of body.split(/\s+/)) {
    const eq = token.indexOf("=");
    if (eq <= 0) continue;
    const key = token.slice(0, eq).trim().toLowerCase();
    const val = token.slice(eq + 1).trim();
    if (key === "align") out.align = normalizeImageAlign(val);
    else if (key === "width") out.width = normalizeImageWidth(val);
  }
  return out;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isSafeEditorUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  if (url.startsWith("#")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeEditorImageUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (url.startsWith("/api/editor/images/") || url.startsWith("/uploads/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeMdBracket(text: string): string {
  return text.replace(/[\[\]\r\n]/g, (ch) => (ch === "[" || ch === "]" ? `\\${ch}` : " ")).trim();
}

function escapeMdTitle(text: string): string {
  return text.replace(/["\r\n]/g, (ch) => (ch === '"' ? '\\"' : " ")).trim();
}

export function formatMarkdownImage(
  src: string,
  alt: string,
  caption: string,
  align?: ImageAlign | null,
  width?: string | null
): string {
  const safeAlt = escapeMdBracket(alt);
  const safeCaption = escapeMdTitle(caption);
  const base = safeCaption ? `![${safeAlt}](${src} "${safeCaption}")` : `![${safeAlt}](${src})`;
  const safeAlign = normalizeImageAlign(align);
  const safeWidth = normalizeImageWidth(width);
  const attrs: string[] = [];
  if (safeAlign) attrs.push(`align=${safeAlign}`);
  if (safeWidth) attrs.push(`width=${safeWidth}`);
  return attrs.length > 0 ? `${base}{${attrs.join(" ")}}` : base;
}

export function buildImageFigureHtml(
  src: string,
  alt = "",
  caption = "",
  align?: ImageAlign | null,
  width?: string | null
): string {
  const safeSrc = isSafeEditorImageUrl(src) ? src.trim() : "";
  if (!safeSrc) return "";
  const escSrc = escapeHtml(safeSrc);
  const escAlt = escapeHtml(alt.trim());
  const escCaption = escapeHtml(caption.trim());
  const safeAlign = normalizeImageAlign(align) ?? "center";
  const safeWidth = normalizeImageWidth(width) ?? "";
  const boxStyle = safeWidth ? ` style="width:${escapeHtml(safeWidth)};max-width:100%"` : "";
  const displayCaption = escCaption || escAlt || "Chưa có chú thích ảnh";
  const captionCls = escCaption || escAlt ? "rte-figure-caption" : "rte-figure-caption rte-figure-caption-empty";
  const sizeBadge = safeWidth ? `<span class="rte-img-size-pill">${escapeHtml(safeWidth)}</span>` : "";

  return [
    `<figure class="rte-figure" data-editor-image="1" data-src="${escSrc}" data-alt="${escAlt}" data-caption="${escCaption}" data-align="${safeAlign}" data-width="${escapeHtml(safeWidth)}" contenteditable="false">`,
    `<div class="rte-figure-stage rte-stage-${safeAlign}">`,
    `<div class="rte-img-box"${boxStyle}>`,
    `<img src="${escSrc}" alt="${escAlt}" draggable="false" />`,
    `<span class="rte-resize-handle rte-handle-nw" data-resize-handle="nw" title="Kéo góc để đổi kích thước"></span>`,
    `<span class="rte-resize-handle rte-handle-ne" data-resize-handle="ne" title="Kéo góc để đổi kích thước"></span>`,
    `<span class="rte-resize-handle rte-handle-sw" data-resize-handle="sw" title="Kéo góc để đổi kích thước"></span>`,
    `<span class="rte-resize-handle rte-handle-se" data-resize-handle="se" title="Kéo góc để đổi kích thước"></span>`,
    `<span class="rte-resize-live" aria-hidden="true"></span>`,
    `</div>`,
    `</div>`,
    `<figcaption class="rte-figure-bar">`,
    `<span class="${captionCls}">${displayCaption}</span>`,
    `${sizeBadge}`,
    `<span class="rte-figure-actions">`,
    `<button type="button" data-img-action="edit" class="rte-img-btn">Tùy chỉnh ảnh</button>`,
    `<button type="button" data-img-action="before" class="rte-img-btn" title="Chèn đoạn văn phía trên">+ Trên</button>`,
    `<button type="button" data-img-action="after" class="rte-img-btn" title="Chèn đoạn văn phía dưới">+ Dưới</button>`,
    `<button type="button" data-img-action="remove" class="rte-img-btn rte-img-btn-danger">Xóa</button>`,
    `</span>`,
    `</figcaption>`,
    `</figure>`,
  ].join("");
}

function renderInlineMarkdown(raw: string): string {
  const codeTokens: string[] = [];
  let text = raw.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = codeTokens.push(`<code>${escapeHtml(code)}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });

  text = escapeHtml(text);

  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const decodedUrl = url.replace(/&amp;/g, "&");
    if (!isSafeEditorUrl(decodedUrl)) return label;
    return `<a href="${escapeHtml(decodedUrl)}">${label}</a>`;
  });

  text = text.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/__(.+?)__/g, "<strong>$1</strong>");
  text = text.replace(/~~(.+?)~~/g, "<del>$1</del>");
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  text = text.replace(/(?<!_)_([^_\n]+)_(?!_)/g, "<em>$1</em>");

  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, i: string) => codeTokens[Number(i)] ?? "");
  return text;
}

const STANDALONE_IMG_RE = /^!\[([^\]]*)\]\(([^\s)]+)(?:\s+"((?:\\"|[^"])*)")?\)(\{[^}\n]+\})?\s*$/;
const ALIGN_OPEN_RE = /^:::align\s+(left|center|right|justify)\s*$/i;
const ALIGN_CLOSE_RE = /^:::\s*$/;
const FENCE_RE = /^```([a-zA-Z0-9_-]*)\s*$/;
const HEADING_RE = /^(#{1,4})\s+(.+)$/;
const UL_RE = /^[-*+]\s+(.+)$/;
const OL_RE = /^\d+[.)]\s+(.+)$/;
const HR_RE = /^(?:---+|\*\*\*+|___+)\s*$/;
const TABLE_SEP_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;

function applyAlignAttr(htmlBlock: string, align: TextAlign | null): string {
  if (!align || align === "left") return htmlBlock;
  return htmlBlock.replace(/^<(p|h[1-4]|blockquote|ul|ol)\b/, `<$1 data-align="${align}"`);
}

function parseMarkdownBlocks(lines: string[], inheritedAlign: TextAlign | null = null): string[] {
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }

    // Khối căn lề :::align <align> ... :::
    const alignOpen = ALIGN_OPEN_RE.exec(trimmed);
    if (alignOpen && !inheritedAlign) {
      const targetAlign = normalizeTextAlign(alignOpen[1]);
      i++;
      const innerLines: string[] = [];
      while (i < lines.length && !ALIGN_CLOSE_RE.test(lines[i].trim())) {
        innerLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && ALIGN_CLOSE_RE.test(lines[i].trim())) i++;
      blocks.push(...parseMarkdownBlocks(innerLines, targetAlign));
      continue;
    }

    // Fenced code block
    const fence = FENCE_RE.exec(trimmed);
    if (fence) {
      const lang = fence[1] || "";
      i++;
      const codeLines: string[] = [];
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(`<pre data-lang="${escapeHtml(lang)}"><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // Standalone image (kèm optional caption & {align=... width=...})
    const imgMatch = STANDALONE_IMG_RE.exec(trimmed);
    if (imgMatch && isSafeEditorImageUrl(imgMatch[2])) {
      const alt = imgMatch[1].replace(/\\([\[\]])/g, "$1");
      const src = imgMatch[2];
      const caption = (imgMatch[3] ?? "").replace(/\\"/g, '"');
      const attrs = parseImageAttrBlock(imgMatch[4]);
      blocks.push(buildImageFigureHtml(src, alt, caption, attrs.align, attrs.width));
      i++;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(trimmed)) {
      blocks.push("<hr />");
      i++;
      continue;
    }

    // Heading H1..H4
    const heading = HEADING_RE.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      blocks.push(applyAlignAttr(`<h${level}>${renderInlineMarkdown(heading[2].trim())}</h${level}>`, inheritedAlign));
      i++;
      continue;
    }

    // GFM Table
    if (i + 1 < lines.length && line.includes("|") && TABLE_SEP_RE.test(lines[i + 1])) {
      const tableLines: string[] = [line, lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim() !== "" && lines[i].includes("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      const rawTable = tableLines.join("\n");
      blocks.push(
        `<div class="rte-raw-block" data-raw-md="${escapeHtml(rawTable)}" contenteditable="false">` +
          `<div class="rte-raw-label">Bảng Markdown (chỉnh trong tab Markdown)</div>` +
          `<pre>${escapeHtml(rawTable)}</pre>` +
        `</div>`
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      blocks.push(applyAlignAttr(`<blockquote><p>${quoteLines.map(renderInlineMarkdown).join("<br>")}</p></blockquote>`, inheritedAlign));
      continue;
    }

    // Unordered list
    if (UL_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && UL_RE.test(lines[i].trim())) {
        const m = UL_RE.exec(lines[i].trim());
        if (m) items.push(`<li>${renderInlineMarkdown(m[1])}</li>`);
        i++;
      }
      blocks.push(applyAlignAttr(`<ul>${items.join("")}</ul>`, inheritedAlign));
      continue;
    }

    // Ordered list
    if (OL_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && OL_RE.test(lines[i].trim())) {
        const m = OL_RE.exec(lines[i].trim());
        if (m) items.push(`<li>${renderInlineMarkdown(m[1])}</li>`);
        i++;
      }
      blocks.push(applyAlignAttr(`<ol>${items.join("")}</ol>`, inheritedAlign));
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === "" ||
        ALIGN_OPEN_RE.test(curTrim) ||
        ALIGN_CLOSE_RE.test(curTrim) ||
        FENCE_RE.test(curTrim) ||
        STANDALONE_IMG_RE.test(curTrim) ||
        HR_RE.test(curTrim) ||
        HEADING_RE.test(curTrim) ||
        /^\s*>\s?/.test(cur) ||
        UL_RE.test(curTrim) ||
        OL_RE.test(curTrim) ||
        (i + 1 < lines.length && cur.includes("|") && TABLE_SEP_RE.test(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push(applyAlignAttr(`<p>${paraLines.map(renderInlineMarkdown).join("<br>")}</p>`, inheritedAlign));
    } else {
      i++;
    }
  }

  return blocks;
}

export function markdownToEditorHtml(markdown: string): string {
  const normalized = (markdown ?? "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "<p><br></p>";

  const blocks = parseMarkdownBlocks(normalized.split("\n"), null);

  const last = blocks[blocks.length - 1] ?? "";
  if (last.startsWith("<figure") || last.startsWith('<div class="rte-raw-block')) {
    blocks.push("<p><br></p>");
  }

  return blocks.length > 0 ? blocks.join("") : "<p><br></p>";
}

function serializeInline(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent ?? "").replace(/\u00A0/g, " ");
  }
  if (node.nodeType !== 1) return "";

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === "br") return "\n";

  if (tag === "img") {
    const src = el.getAttribute("src") ?? "";
    if (!isSafeEditorImageUrl(src)) return "";
    const alt = el.getAttribute("alt") ?? "";
    const caption = el.getAttribute("title") ?? "";
    return formatMarkdownImage(src, alt, caption);
  }

  const inner = Array.from(el.childNodes).map(serializeInline).join("");
  if (!inner && tag !== "code") return "";

  switch (tag) {
    case "strong":
    case "b": {
      const t = inner.trim();
      return t ? `**${t}**` : "";
    }
    case "em":
    case "i": {
      const t = inner.trim();
      return t ? `*${t}*` : "";
    }
    case "del":
    case "s":
    case "strike": {
      const t = inner.trim();
      return t ? `~~${t}~~` : "";
    }
    case "code": {
      const text = (el.textContent ?? "").replace(/\u00A0/g, " ");
      if (!text) return "";
      return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
    }
    case "a": {
      const href = el.getAttribute("href") ?? "";
      const label = inner.trim();
      if (!label) return "";
      if (!isSafeEditorUrl(href)) return label;
      return `[${label}](${href})`;
    }
    default:
      return inner;
  }
}

function serializeList(listEl: HTMLElement, ordered: boolean, depth = 0): string {
  const indent = "  ".repeat(depth);
  const lines: string[] = [];
  let idx = 1;
  for (const child of Array.from(listEl.children)) {
    if (child.tagName.toLowerCase() !== "li") continue;
    const parts: string[] = [];
    const nested: string[] = [];
    for (const n of Array.from(child.childNodes)) {
      if (n.nodeType === 1) {
        const t = (n as HTMLElement).tagName.toLowerCase();
        if (t === "ul") {
          nested.push(serializeList(n as HTMLElement, false, depth + 1));
          continue;
        }
        if (t === "ol") {
          nested.push(serializeList(n as HTMLElement, true, depth + 1));
          continue;
        }
      }
      parts.push(serializeInline(n));
    }
    const text = parts.join("").replace(/\n+$/, "").trim();
    const prefix = ordered ? `${idx++}. ` : "- ";
    if (text || nested.length > 0) {
      lines.push(`${indent}${prefix}${text}`);
      for (const sub of nested) {
        if (sub) lines.push(sub);
      }
    }
  }
  return lines.join("\n");
}

function getElementTextAlign(el: HTMLElement): TextAlign | null {
  const fromData = normalizeTextAlign(el.dataset.align);
  if (fromData) return fromData;
  const fromStyle = normalizeTextAlign(el.style?.textAlign);
  return fromStyle;
}

function wrapAlignedBlock(mdBlock: string, align: TextAlign | null): string {
  if (!align || align === "left") return mdBlock;
  return `:::align ${align}\n\n${mdBlock}\n\n:::`;
}

function serializeBlock(node: Node): string[] {
  if (node.nodeType === 3) {
    const text = (node.textContent ?? "").replace(/\u00A0/g, " ").trim();
    return text ? [text] : [];
  }
  if (node.nodeType !== 1) return [];

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (el.dataset.editorImage === "1") {
    const src = el.dataset.src ?? el.querySelector("img")?.getAttribute("src") ?? "";
    if (!isSafeEditorImageUrl(src)) return [];
    const alt = el.dataset.alt ?? "";
    const caption = el.dataset.caption ?? "";
    const align = normalizeImageAlign(el.dataset.align);
    const width = normalizeImageWidth(el.dataset.width);
    // Chỉ lưu align khi người dùng chọn rõ (hoặc khi khác mặc định); lưu luôn align nếu không trống để đảm bảo nhất quán
    return [formatMarkdownImage(src, alt, caption, align, width)];
  }

  if (typeof el.dataset.rawMd === "string") {
    return [el.dataset.rawMd];
  }

  if (tag === "hr") return ["---"];

  const align = getElementTextAlign(el);

  if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
    const level = Number(tag[1]);
    const text = Array.from(el.childNodes).map(serializeInline).join("").replace(/\n+/g, " ").trim();
    return text ? [wrapAlignedBlock(`${"#".repeat(level)} ${text}`, align)] : [];
  }

  if (tag === "pre") {
    const lang = (el.dataset.lang ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
    const code = (el.textContent ?? "").replace(/\r\n?/g, "\n").replace(/\n$/, "");
    return [`\`\`\`${lang}\n${code}\n\`\`\``];
  }

  if (tag === "blockquote") {
    const innerBlocks = Array.from(el.childNodes).flatMap(serializeBlock);
    const raw = innerBlocks.length
      ? innerBlocks.join("\n\n")
      : Array.from(el.childNodes).map(serializeInline).join("").trim();
    if (!raw.trim()) return [];
    const quoteMd = raw
      .split("\n")
      .map((l) => `> ${l}`)
      .join("\n");
    return [wrapAlignedBlock(quoteMd, align)];
  }

  if (tag === "ul" || tag === "ol") {
    const listMd = serializeList(el, tag === "ol", 0);
    return listMd ? [wrapAlignedBlock(listMd, align)] : [];
  }

  if (tag === "p" || tag === "div") {
    const hasBlockChild = Array.from(el.children).some((c) => {
      const ct = c.tagName.toLowerCase();
      return (
        c.getAttribute("data-editor-image") === "1" ||
        c.hasAttribute("data-raw-md") ||
        ["p", "div", "h1", "h2", "h3", "h4", "ul", "ol", "blockquote", "pre", "figure", "hr"].includes(ct)
      );
    });
    if (hasBlockChild) {
      return Array.from(el.childNodes).flatMap(serializeBlock);
    }
    const text = Array.from(el.childNodes)
      .map(serializeInline)
      .join("")
      .replace(/^\n+|\n+$/g, "");
    return text.trim() ? [wrapAlignedBlock(text, align)] : [];
  }

  const fallback = serializeInline(el).trim();
  return fallback ? [fallback] : [];
}

export function editorDomToMarkdown(root: HTMLElement): string {
  const blocks = Array.from(root.childNodes).flatMap(serializeBlock);
  return blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
