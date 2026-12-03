"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/Markdown";
import {
  buildImageFigureHtml,
  editorDomToMarkdown,
  isSafeEditorUrl,
  markdownToEditorHtml,
  normalizeImageAlign,
  normalizeImageWidth,
  normalizeTextAlign,
  type ImageAlign,
  type TextAlign,
} from "@/lib/editor-markdown";

type Mode = "visual" | "markdown" | "preview";

type EditingImageState = {
  element: HTMLElement;
  src: string;
  alt: string;
  caption: string;
  align: ImageAlign;
  width: string;
  sizeInputValue: string;
  sizeInputUnit: "%" | "px";
  naturalWidth: number;
  naturalHeight: number;
};

type LinkDialogState = {
  url: string;
  text: string;
};

type ActiveFormats = {
  h2: boolean;
  h3: boolean;
  blockquote: boolean;
  pre: boolean;
  ul: boolean;
  ol: boolean;
  bold: boolean;
  italic: boolean;
  strikeThrough: boolean;
  align: TextAlign;
};

const DEFAULT_FORMATS: ActiveFormats = {
  h2: false,
  h3: false,
  blockquote: false,
  pre: false,
  ul: false,
  ol: false,
  bold: false,
  italic: false,
  strikeThrough: false,
  align: "left",
};

const MAX_HISTORY = 60;
const ACCEPTED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const WIDTH_PRESETS = ["25%", "50%", "75%", "100%"] as const;

function createParagraph(): HTMLParagraphElement {
  const p = document.createElement("p");
  p.appendChild(document.createElement("br"));
  return p;
}

function placeCaretInside(el: HTMLElement, atEnd = true) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(!atEnd);
  sel.removeAllRanges();
  sel.addRange(range);
}

function findDirectChildBlock(root: HTMLElement, node: Node | null): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur.parentNode === root && cur.nodeType === 1) {
      return cur as HTMLElement;
    }
    cur = cur.parentNode;
  }
  return null;
}

function splitWidthValue(width: string): { value: string; unit: "%" | "px" } {
  const m = /^(\d{1,4})(px|%)$/.exec(width.trim().toLowerCase());
  if (!m) return { value: "", unit: "%" };
  return { value: m[1], unit: m[2] === "px" ? "px" : "%" };
}

function readImagePanelState(figure: HTMLElement): EditingImageState {
  const img = figure.querySelector("img");
  const align = normalizeImageAlign(figure.dataset.align) ?? "center";
  const width = normalizeImageWidth(figure.dataset.width) ?? "";
  const split = splitWidthValue(width);
  return {
    element: figure,
    src: figure.dataset.src ?? img?.getAttribute("src") ?? "",
    alt: figure.dataset.alt ?? img?.getAttribute("alt") ?? "",
    caption: figure.dataset.caption ?? "",
    align,
    width,
    sizeInputValue: split.value,
    sizeInputUnit: split.unit,
    naturalWidth: img?.naturalWidth ?? 0,
    naturalHeight: img?.naturalHeight ?? 0,
  };
}

function applyFigureVisuals(figure: HTMLElement, align: ImageAlign, width: string) {
  figure.dataset.align = align;
  figure.dataset.width = width;

  const stage = figure.querySelector<HTMLElement>(".rte-figure-stage");
  if (stage) {
    stage.classList.remove("rte-stage-left", "rte-stage-center", "rte-stage-right");
    stage.classList.add(`rte-stage-${align}`);
  }

  const box = figure.querySelector<HTMLElement>(".rte-img-box");
  if (box) {
    if (width) {
      box.style.width = width;
      box.style.maxWidth = "100%";
    } else {
      box.style.removeProperty("width");
      box.style.maxWidth = "100%";
    }
  }

  const bar = figure.querySelector<HTMLElement>(".rte-figure-bar");
  const existingPill = figure.querySelector<HTMLElement>(".rte-img-size-pill");
  if (width) {
    if (existingPill) {
      existingPill.textContent = width;
    } else if (bar) {
      const pill = document.createElement("span");
      pill.className = "rte-img-size-pill";
      pill.textContent = width;
      const actions = bar.querySelector(".rte-figure-actions");
      if (actions) bar.insertBefore(pill, actions);
      else bar.appendChild(pill);
    }
  } else if (existingPill) {
    existingPill.remove();
  }
}

/* Crisp compact SVG icons for toolbar */
const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  className: "h-4 w-4",
};

const AlignLeftIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6h16M4 10h11M4 14h16M4 18h10" />
  </svg>
);
const AlignCenterIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />
  </svg>
);
const AlignRightIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6h16M9 10h11M4 14h16M10 18h10" />
  </svg>
);
const AlignJustifyIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />
  </svg>
);
const BulletListIcon = () => (
  <svg {...iconProps}>
    <circle cx="4.5" cy="7" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="17" r="1" fill="currentColor" stroke="none" />
    <path d="M9 7h11M9 12h11M9 17h11" />
  </svg>
);
const NumberListIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6h1.5v4M4 10h3M4 15h2.5l-2.5 3h3M10 7h10M10 12h10M10 17h10" />
  </svg>
);
const QuoteIcon = () => (
  <svg {...iconProps}>
    <path d="M9.5 8H6a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h2v1a2 2 0 0 1-2 2H5M19.5 8H16a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h2v1a2 2 0 0 1-2 2h-1" />
  </svg>
);
const CodeBlockIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="m9.5 9-2.5 3 2.5 3M14.5 9l2.5 3-2.5 3" />
  </svg>
);
const LinkIcon = () => (
  <svg {...iconProps}>
    <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.23" />
    <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07l1.42-1.42" />
  </svg>
);

export function RichTextEditor({
  name = "content",
  defaultValue = "",
  required = false,
  maxLength,
  rows = 20,
  textareaClassName,
  hint,
  uploadScope = "blog",
  placeholder = "Bắt đầu viết nội dung bài viết... Bạn có thể kéo thả hoặc dán ảnh trực tiếp vào đây.",
}: {
  name?: string;
  defaultValue?: string;
  required?: boolean;
  maxLength?: number;
  rows?: number;
  textareaClassName: string;
  hint?: React.ReactNode;
  uploadScope?: "post" | "blog";
  placeholder?: string;
}) {
  const [markdown, setMarkdown] = useState(defaultValue);
  const [mode, setMode] = useState<Mode>("visual");
  const [uploadingCount, setUploadingCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [linkDialog, setLinkDialog] = useState<LinkDialogState | null>(null);
  const [editingImage, setEditingImage] = useState<EditingImageState | null>(null);
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const selectedFigureRef = useRef<HTMLElement | null>(null);
  const isComposingRef = useRef(false);
  const justResizedAtRef = useRef(0);

  const historyRef = useRef<string[]>([defaultValue]);
  const historyIndexRef = useRef<number>(0);
  const lastSnapshotAtRef = useRef<number>(0);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < historyRef.current.length - 1,
    });
  }, []);

  const pushHistory = useCallback(
    (nextMd: string, force = false) => {
      const stack = historyRef.current;
      const idx = historyIndexRef.current;
      if (stack[idx] === nextMd) return;

      const now = Date.now();
      if (!force && now - lastSnapshotAtRef.current < 550 && idx === stack.length - 1 && idx > 0) {
        stack[idx] = nextMd;
        lastSnapshotAtRef.current = now;
        syncHistoryMeta();
        return;
      }

      const trimmed = stack.slice(0, idx + 1);
      trimmed.push(nextMd);
      if (trimmed.length > MAX_HISTORY) {
        trimmed.shift();
      }
      historyRef.current = trimmed;
      historyIndexRef.current = trimmed.length - 1;
      lastSnapshotAtRef.current = now;
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const syncFromDom = useCallback(
    (forceSnapshot = false) => {
      const el = editorRef.current;
      if (!el) return;
      const nextMd = editorDomToMarkdown(el);
      setMarkdown(nextMd);
      pushHistory(nextMd, forceSnapshot);
    },
    [pushHistory]
  );

  const loadMarkdownIntoDom = useCallback((md: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = markdownToEditorHtml(md);
    selectedFigureRef.current = null;
    setEditingImage(null);
  }, []);

  useEffect(() => {
    if (mode === "visual") {
      loadMarkdownIntoDom(markdown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const updateToolbarState = useCallback(() => {
    const root = editorRef.current;
    if (!root || mode !== "visual") return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) return;

    const block = findDirectChildBlock(root, sel.anchorNode);
    const tag = block?.tagName.toLowerCase() ?? "p";
    const blockAlign =
      normalizeTextAlign(block?.dataset.align) ??
      normalizeTextAlign(block?.style?.textAlign) ??
      "left";

    const next: ActiveFormats = {
      h2: tag === "h2",
      h3: tag === "h3",
      blockquote: tag === "blockquote",
      pre: tag === "pre",
      ul: tag === "ul",
      ol: tag === "ol",
      bold: false,
      italic: false,
      strikeThrough: false,
      align: blockAlign,
    };

    try {
      next.bold = document.queryCommandState("bold");
      next.italic = document.queryCommandState("italic");
      next.strikeThrough = document.queryCommandState("strikeThrough");
    } catch {
      // Một số trình duyệt có thể từ chối queryCommandState khi vùng chọn rỗng
    }
    setActiveFormats(next);
  }, [mode]);

  const saveSelection = useCallback(() => {
    const root = editorRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (root.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  // Đồng bộ vùng bôi đen liên tục (sửa triệt để lỗi bấm nút B/I/S ghi đè vùng chọn)
  useEffect(() => {
    if (mode !== "visual") return;
    const onSelectionChange = () => {
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
        updateToolbarState();
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [mode, updateToolbarState]);

  const restoreSelection = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    root.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current && root.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  const ensureVisualFocus = useCallback(() => {
    if (mode !== "visual") return false;
    const root = editorRef.current;
    if (!root) return false;
    const sel = window.getSelection();
    const hasLiveSelectionInEditor =
      Boolean(sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer));

    if (hasLiveSelectionInEditor && sel) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      if (document.activeElement !== root) {
        root.focus({ preventScroll: true });
      }
      return true;
    }

    restoreSelection();
    return true;
  }, [mode, restoreSelection]);

  const clearSelectedFigure = useCallback(() => {
    if (selectedFigureRef.current) {
      selectedFigureRef.current.removeAttribute("data-selected");
      selectedFigureRef.current = null;
    }
  }, []);

  const selectFigure = useCallback(
    (fig: HTMLElement) => {
      clearSelectedFigure();
      fig.setAttribute("data-selected", "1");
      selectedFigureRef.current = fig;
      setLinkDialog(null);
      setEditingImage(readImagePanelState(fig));
    },
    [clearSelectedFigure]
  );

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    const targetMd = historyRef.current[historyIndexRef.current];
    setMarkdown(targetMd);
    if (mode === "visual") {
      loadMarkdownIntoDom(targetMd);
    }
    syncHistoryMeta();
  }, [loadMarkdownIntoDom, mode, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    const targetMd = historyRef.current[historyIndexRef.current];
    setMarkdown(targetMd);
    if (mode === "visual") {
      loadMarkdownIntoDom(targetMd);
    }
    syncHistoryMeta();
  }, [loadMarkdownIntoDom, mode, syncHistoryMeta]);

  const execInline = useCallback(
    (command: "bold" | "italic" | "strikeThrough" | "insertUnorderedList" | "insertOrderedList") => {
      if (!ensureVisualFocus()) return;
      document.execCommand(command, false);
      saveSelection();
      syncFromDom(true);
      updateToolbarState();
    },
    [ensureVisualFocus, saveSelection, syncFromDom, updateToolbarState]
  );

  const applyTextAlign = useCallback(
    (align: TextAlign) => {
      if (!ensureVisualFocus()) return;
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0) return;

      const range = sel.getRangeAt(0);
      const targets: HTMLElement[] = [];

      if (range.collapsed) {
        const block = findDirectChildBlock(root, range.startContainer);
        if (block && block.dataset.editorImage !== "1" && typeof block.dataset.rawMd !== "string" && block.tagName.toLowerCase() !== "pre") {
          targets.push(block);
        }
      } else {
        for (const child of Array.from(root.children)) {
          const el = child as HTMLElement;
          if (el.dataset.editorImage === "1" || typeof el.dataset.rawMd === "string" || el.tagName.toLowerCase() === "pre") {
            continue;
          }
          try {
            if (range.intersectsNode(el)) targets.push(el);
          } catch {
            // Bỏ qua node không thuộc document
          }
        }
        if (targets.length === 0) {
          const fallback = findDirectChildBlock(root, range.startContainer);
          if (fallback && fallback.dataset.editorImage !== "1") targets.push(fallback);
        }
      }

      if (targets.length === 0) return;

      for (const el of targets) {
        el.style.removeProperty("text-align");
        if (align === "left") {
          el.removeAttribute("data-align");
        } else {
          el.dataset.align = align;
        }
      }

      syncFromDom(true);
      updateToolbarState();
    },
    [ensureVisualFocus, syncFromDom, updateToolbarState]
  );

  const toggleBlockTag = useCallback(
    (targetTag: "p" | "h2" | "h3" | "blockquote" | "pre") => {
      if (!ensureVisualFocus()) return;
      const root = editorRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0) return;

      const curBlock = findDirectChildBlock(root, sel.anchorNode);
      const curTag = curBlock?.tagName.toLowerCase();
      const preservedAlign = normalizeTextAlign(curBlock?.dataset.align);

      if (targetTag === "pre") {
        if (curBlock && curTag === "pre") {
          const p = document.createElement("p");
          p.textContent = curBlock.textContent ?? "";
          if (!p.textContent) p.appendChild(document.createElement("br"));
          curBlock.replaceWith(p);
          placeCaretInside(p, true);
        } else {
          const text = sel.toString() || curBlock?.textContent || "";
          const pre = document.createElement("pre");
          const code = document.createElement("code");
          code.textContent = text || "// Nhập đoạn mã tại đây";
          pre.appendChild(code);
          if (curBlock && curBlock.dataset.editorImage !== "1") {
            curBlock.replaceWith(pre);
          } else {
            root.appendChild(pre);
          }
          if (!pre.nextSibling) {
            pre.after(createParagraph());
          }
          placeCaretInside(code, true);
        }
        syncFromDom(true);
        updateToolbarState();
        return;
      }

      const nextTag = curTag === targetTag && targetTag !== "p" ? "p" : targetTag;
      document.execCommand("formatBlock", false, `<${nextTag}>`);

      // Giữ lại căn lề của đoạn vừa đổi sang H2/H3/Quote
      if (preservedAlign && preservedAlign !== "left") {
        const updatedSel = window.getSelection();
        const updatedBlock = findDirectChildBlock(root, updatedSel?.anchorNode ?? null);
        if (updatedBlock && updatedBlock.dataset.editorImage !== "1") {
          updatedBlock.dataset.align = preservedAlign;
        }
      }

      syncFromDom(true);
      updateToolbarState();
    },
    [ensureVisualFocus, syncFromDom, updateToolbarState]
  );

  const toggleInlineCode = useCallback(() => {
    if (!ensureVisualFocus()) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const parentCode =
      range.commonAncestorContainer.nodeType === 1
        ? (range.commonAncestorContainer as HTMLElement).closest("code")
        : range.commonAncestorContainer.parentElement?.closest("code");

    if (parentCode && editorRef.current?.contains(parentCode) && parentCode.parentElement?.tagName.toLowerCase() !== "pre") {
      const textNode = document.createTextNode(parentCode.textContent ?? "");
      parentCode.replaceWith(textNode);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(textNode);
      nextRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    } else {
      const selected = range.toString() || "code";
      const code = document.createElement("code");
      code.textContent = selected;
      range.deleteContents();
      range.insertNode(code);
      const space = document.createTextNode("\u00A0");
      code.after(space);
      const nextRange = document.createRange();
      nextRange.setStartAfter(space);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    syncFromDom(true);
  }, [ensureVisualFocus, syncFromDom]);

  const openLinkDialog = useCallback(() => {
    if (mode !== "visual") return;
    saveSelection();
    const sel = window.getSelection();
    const selectedText = sel && editorRef.current?.contains(sel.anchorNode) ? sel.toString() : "";
    const existingLink =
      sel?.anchorNode?.nodeType === 1
        ? (sel.anchorNode as HTMLElement).closest("a")
        : sel?.anchorNode?.parentElement?.closest("a");
    clearSelectedFigure();
    setEditingImage(null);
    setLinkDialog({
      url: existingLink?.getAttribute("href") ?? "https://",
      text: selectedText || existingLink?.textContent || "",
    });
  }, [clearSelectedFigure, mode, saveSelection]);

  const applyLink = useCallback(() => {
    if (!linkDialog) return;
    const url = linkDialog.url.trim();
    if (!isSafeEditorUrl(url)) {
      setErrorMsg("Liên kết không hợp lệ. Chỉ chấp nhận https://, http://, / hoặc #.");
      return;
    }
    setErrorMsg(null);
    restoreSelection();
    const sel = window.getSelection();
    const root = editorRef.current;
    if (!sel || !root) return;

    const a = document.createElement("a");
    a.href = url;
    a.textContent = linkDialog.text.trim() || url;

    if (sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(a);
      const space = document.createTextNode(" ");
      a.after(space);
      const nextRange = document.createRange();
      nextRange.setStartAfter(space);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    } else {
      const p = document.createElement("p");
      p.appendChild(a);
      root.appendChild(p);
      placeCaretInside(p, true);
    }
    setLinkDialog(null);
    syncFromDom(true);
  }, [linkDialog, restoreSelection, syncFromDom]);

  const insertImageAtCursor = useCallback(
    (src: string, alt = "", caption = "") => {
      const root = editorRef.current;
      if (!root) return;

      const wrapper = document.createElement("div");
      wrapper.innerHTML = buildImageFigureHtml(src, alt, caption, "center", "");
      const figure = wrapper.firstElementChild as HTMLElement | null;
      if (!figure) return;

      const afterP = createParagraph();

      let range = savedRangeRef.current;
      const sel = window.getSelection();
      if ((!range || !root.contains(range.commonAncestorContainer)) && sel && sel.rangeCount > 0) {
        const cur = sel.getRangeAt(0);
        if (root.contains(cur.commonAncestorContainer)) {
          range = cur.cloneRange();
        }
      }

      const block = range ? findDirectChildBlock(root, range.startContainer) : null;

      if (block && block.dataset.editorImage === "1") {
        block.after(figure);
        figure.after(afterP);
        placeCaretInside(afterP, true);
      } else if (block && range && !["ul", "ol", "pre"].includes(block.tagName.toLowerCase())) {
        const tailRange = document.createRange();
        tailRange.selectNodeContents(block);
        tailRange.setStart(range.endContainer, range.endOffset);
        const tailFragment = tailRange.extractContents();
        const tailText = (tailFragment.textContent ?? "").trim();

        const beforeText = (block.textContent ?? "").trim();
        if (!beforeText && !block.querySelector("img")) {
          block.replaceWith(figure);
        } else {
          block.after(figure);
        }

        if (tailText) {
          const tailP = document.createElement("p");
          const prevAlign = normalizeTextAlign(block.dataset.align);
          if (prevAlign && prevAlign !== "left") tailP.dataset.align = prevAlign;
          tailP.appendChild(tailFragment);
          figure.after(tailP);
          placeCaretInside(tailP, false);
        } else {
          figure.after(afterP);
          placeCaretInside(afterP, true);
        }
      } else if (block) {
        block.after(figure);
        figure.after(afterP);
        placeCaretInside(afterP, true);
      } else {
        root.appendChild(figure);
        root.appendChild(afterP);
        placeCaretInside(afterP, true);
      }

      saveSelection();
      syncFromDom(true);
    },
    [saveSelection, syncFromDom]
  );

  const uploadFiles = useCallback(
    async (files: File[]) => {
      const validFiles = files.filter((f) => f && f.size > 0);
      if (!validFiles.length) return;

      setErrorMsg(null);
      setUploadingCount((c) => c + validFiles.length);

      try {
        for (const file of validFiles) {
          if (file.type && !ACCEPTED_MIME.has(file.type.toLowerCase())) {
            setErrorMsg(`File "${file.name}" không hợp lệ. Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.`);
            continue;
          }
          if (file.size > 5 * 1024 * 1024) {
            setErrorMsg(`Ảnh "${file.name}" vượt quá giới hạn 5MB.`);
            continue;
          }

          const fd = new FormData();
          fd.set("image", file);
          fd.set("scope", uploadScope);

          const res = await fetch("/api/editor/images", { method: "POST", body: fd });
          const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
          if (!res.ok || !data.url) {
            setErrorMsg(data.error || `Không tải được ảnh "${file.name}".`);
            continue;
          }

          const fallbackAlt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 120);
          if (mode === "visual") {
            insertImageAtCursor(data.url, fallbackAlt, "");
          } else {
            const mdImg = `\n\n![${fallbackAlt}](${data.url})\n\n`;
            setMarkdown((prev) => {
              const next = `${prev.trimEnd()}${mdImg}`.trim();
              pushHistory(next, true);
              return next;
            });
          }
        }
      } catch {
        setErrorMsg("Lỗi kết nối khi tải ảnh lên. Vui lòng thử lại.");
      } finally {
        setUploadingCount((c) => Math.max(0, c - validFiles.length));
      }
    },
    [insertImageAtCursor, mode, pushHistory, uploadScope]
  );

  const handleOpenImagePicker = useCallback(() => {
    saveSelection();
    setLinkDialog(null);
    fileInputRef.current?.click();
  }, [saveSelection]);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = "";
      if (files.length) void uploadFiles(files);
    },
    [uploadFiles]
  );

  // Kéo góc phóng to / thu nhỏ ảnh trực quan giữ nguyên tỷ lệ
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      const handle = target.closest<HTMLElement>("[data-resize-handle]");
      if (!handle) return;

      const figure = handle.closest<HTMLElement>('figure[data-editor-image="1"]');
      const stage = figure?.querySelector<HTMLElement>(".rte-figure-stage");
      const box = figure?.querySelector<HTMLElement>(".rte-img-box");
      const img = box?.querySelector<HTMLImageElement>("img");
      const liveBadge = box?.querySelector<HTMLElement>(".rte-resize-live");
      if (!figure || !stage || !box || !img) return;

      e.preventDefault();
      e.stopPropagation();

      selectFigure(figure);
      const corner = handle.dataset.resizeHandle ?? "se";
      const isLeftSide = corner === "nw" || corner === "sw";
      const align = normalizeImageAlign(figure.dataset.align) ?? "center";

      const startX = e.clientX;
      const startWidth = box.getBoundingClientRect().width;
      const stageStyle = window.getComputedStyle(stage);
      const padX = Number.parseFloat(stageStyle.paddingLeft || "0") + Number.parseFloat(stageStyle.paddingRight || "0");
      const maxStageWidth = Math.max(120, Math.floor(stage.clientWidth - padX));
      const aspectRatio = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalHeight / img.naturalWidth : 0;

      figure.setAttribute("data-resizing", "1");
      let finalPx = Math.round(startWidth);

      const onMove = (ev: PointerEvent) => {
        const rawDelta = ev.clientX - startX;
        const signed = isLeftSide ? -rawDelta : rawDelta;
        const multiplier = align === "center" ? 2 : 1;
        finalPx = Math.round(Math.max(80, Math.min(maxStageWidth, startWidth + signed * multiplier)));
        box.style.width = `${finalPx}px`;
        box.style.maxWidth = "100%";
        if (liveBadge) {
          const pct = Math.max(1, Math.min(100, Math.round((finalPx / maxStageWidth) * 100)));
          const estH = aspectRatio > 0 ? ` × ${Math.round(finalPx * aspectRatio)}px` : "";
          liveBadge.textContent = `${finalPx}px (${pct}%)${estH}`;
        }
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        figure.removeAttribute("data-resizing");
        justResizedAtRef.current = Date.now();

        const committedWidth = normalizeImageWidth(`${finalPx}px`) ?? "";
        applyFigureVisuals(figure, align, committedWidth);
        setEditingImage(readImagePanelState(figure));
        syncFromDom(true);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [selectFigure, syncFromDom]
  );

  const handleEditorClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (Date.now() - justResizedAtRef.current < 250) return;
      const target = e.target as HTMLElement;
      if (target.closest("[data-resize-handle]")) return;

      const actionBtn = target.closest<HTMLButtonElement>("[data-img-action]");
      const figure = target.closest<HTMLElement>('figure[data-editor-image="1"]');

      if (actionBtn && figure) {
        e.preventDefault();
        e.stopPropagation();
        const action = actionBtn.dataset.imgAction;
        if (action === "remove") {
          const nextEl = figure.nextElementSibling as HTMLElement | null;
          figure.remove();
          clearSelectedFigure();
          setEditingImage(null);
          if (editorRef.current && editorRef.current.children.length === 0) {
            const p = createParagraph();
            editorRef.current.appendChild(p);
            placeCaretInside(p, true);
          } else if (nextEl) {
            placeCaretInside(nextEl, false);
          }
          syncFromDom(true);
          return;
        }
        if (action === "before") {
          const p = createParagraph();
          figure.before(p);
          clearSelectedFigure();
          setEditingImage(null);
          placeCaretInside(p, true);
          syncFromDom(true);
          return;
        }
        if (action === "after") {
          const p = createParagraph();
          figure.after(p);
          clearSelectedFigure();
          setEditingImage(null);
          placeCaretInside(p, true);
          syncFromDom(true);
          return;
        }
        if (action === "edit") {
          selectFigure(figure);
          return;
        }
      }

      if (figure) {
        selectFigure(figure);
      } else {
        clearSelectedFigure();
        setEditingImage(null);
        saveSelection();
        updateToolbarState();
      }
    },
    [clearSelectedFigure, saveSelection, selectFigure, syncFromDom, updateToolbarState]
  );

  // Cập nhật căn chỉnh ảnh ngay lập tức (độc lập từng ảnh)
  const handleImageAlignChange = useCallback(
    (align: ImageAlign) => {
      if (!editingImage) return;
      applyFigureVisuals(editingImage.element, align, editingImage.width);
      setEditingImage({ ...editingImage, align });
      syncFromDom(true);
    },
    [editingImage, syncFromDom]
  );

  // Áp dụng kích thước nhanh (25% / 50% / 75% / 100%)
  const handleImagePresetWidth = useCallback(
    (preset: string) => {
      if (!editingImage) return;
      const safe = normalizeImageWidth(preset) ?? "";
      applyFigureVisuals(editingImage.element, editingImage.align, safe);
      const split = splitWidthValue(safe);
      setEditingImage({
        ...editingImage,
        width: safe,
        sizeInputValue: split.value,
        sizeInputUnit: split.unit,
      });
      setErrorMsg(null);
      syncFromDom(true);
    },
    [editingImage, syncFromDom]
  );

  // Áp dụng kích thước nhập chính xác (px hoặc %)
  const handleApplyExactImageSize = useCallback(() => {
    if (!editingImage) return;
    const rawNum = editingImage.sizeInputValue.trim();
    if (!rawNum) {
      applyFigureVisuals(editingImage.element, editingImage.align, "");
      setEditingImage({ ...editingImage, width: "" });
      setErrorMsg(null);
      syncFromDom(true);
      return;
    }

    if (!/^\d{1,4}$/.test(rawNum)) {
      setErrorMsg("Kích thước phải là số nguyên dương (10–100% hoặc 80–1600px).");
      return;
    }

    const num = Number.parseInt(rawNum, 10);
    const unit = editingImage.sizeInputUnit;

    if (unit === "%" && (num < 10 || num > 100)) {
      setErrorMsg("Chiều rộng theo phần trăm phải nằm trong khoảng 10% đến 100%.");
      return;
    }

    let finalNum = num;
    if (unit === "px") {
      if (num < 80 || num > 1600) {
        setErrorMsg("Chiều rộng theo pixel phải nằm trong khoảng 80px đến 1600px.");
        return;
      }
      const stage = editingImage.element.querySelector<HTMLElement>(".rte-figure-stage");
      if (stage) {
        const st = window.getComputedStyle(stage);
        const padX = Number.parseFloat(st.paddingLeft || "0") + Number.parseFloat(st.paddingRight || "0");
        const maxStage = Math.floor(stage.clientWidth - padX);
        if (maxStage >= 80 && finalNum > maxStage) {
          finalNum = maxStage;
        }
      }
    }

    const normalized = normalizeImageWidth(`${finalNum}${unit}`);
    if (!normalized) {
      setErrorMsg("Giá trị kích thước ảnh không hợp lệ.");
      return;
    }

    setErrorMsg(null);
    applyFigureVisuals(editingImage.element, editingImage.align, normalized);
    setEditingImage({
      ...editingImage,
      width: normalized,
      sizeInputValue: String(finalNum),
    });
    syncFromDom(true);
  }, [editingImage, syncFromDom]);

  // Đặt lại kích thước & căn chỉnh mặc định cho ảnh đang chọn
  const handleResetImageSize = useCallback(() => {
    if (!editingImage) return;
    applyFigureVisuals(editingImage.element, "center", "");
    setEditingImage({
      ...editingImage,
      align: "center",
      width: "",
      sizeInputValue: "",
      sizeInputUnit: "%",
    });
    setErrorMsg(null);
    syncFromDom(true);
  }, [editingImage, syncFromDom]);

  const saveImageMeta = useCallback(() => {
    if (!editingImage) return;
    const fig = editingImage.element;
    const alt = editingImage.alt.trim().slice(0, 200);
    const caption = editingImage.caption.trim().slice(0, 240);

    fig.dataset.alt = alt;
    fig.dataset.caption = caption;
    const img = fig.querySelector("img");
    if (img) img.setAttribute("alt", alt);
    const captionEl = fig.querySelector(".rte-figure-caption");
    if (captionEl) {
      captionEl.textContent = caption || alt || "Chưa có chú thích ảnh";
      captionEl.className = caption || alt ? "rte-figure-caption" : "rte-figure-caption rte-figure-caption-empty";
    }
    setEditingImage({ ...editingImage, alt, caption });
    syncFromDom(true);
  }, [editingImage, syncFromDom]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        execInline("bold");
        return;
      }
      if (mod && e.key.toLowerCase() === "i") {
        e.preventDefault();
        execInline("italic");
        return;
      }
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openLinkDialog();
        return;
      }

      if ((e.key === "Backspace" || e.key === "Delete") && selectedFigureRef.current) {
        e.preventDefault();
        const fig = selectedFigureRef.current;
        const p = createParagraph();
        fig.replaceWith(p);
        clearSelectedFigure();
        setEditingImage(null);
        placeCaretInside(p, true);
        syncFromDom(true);
        return;
      }

      if (e.key === "Enter" && selectedFigureRef.current) {
        e.preventDefault();
        const p = createParagraph();
        selectedFigureRef.current.after(p);
        clearSelectedFigure();
        setEditingImage(null);
        placeCaretInside(p, true);
        syncFromDom(true);
      }
    },
    [clearSelectedFigure, execInline, handleRedo, handleUndo, openLinkDialog, syncFromDom]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageFiles = items
        .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .filter((f): f is File => Boolean(f));

      if (imageFiles.length > 0) {
        e.preventDefault();
        saveSelection();
        void uploadFiles(imageFiles);
        return;
      }

      e.preventDefault();
      const plain = e.clipboardData?.getData("text/plain") ?? "";
      if (plain) {
        document.execCommand("insertText", false, plain);
        syncFromDom(true);
      }
    },
    [saveSelection, syncFromDom, uploadFiles]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
      setIsDragOver(false);
      if (files.length > 0) {
        e.preventDefault();
        saveSelection();
        void uploadFiles(files);
      }
    },
    [saveSelection, uploadFiles]
  );

  const wordCount = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;

  // Tính chiều cao ước tính theo tỷ lệ gốc khi nhập px
  const estimatedHeightPx = (() => {
    if (!editingImage || editingImage.naturalWidth <= 0 || editingImage.naturalHeight <= 0) return null;
    const ratio = editingImage.naturalHeight / editingImage.naturalWidth;
    if (editingImage.sizeInputUnit === "px" && /^\d{2,4}$/.test(editingImage.sizeInputValue.trim())) {
      return Math.round(Number.parseInt(editingImage.sizeInputValue.trim(), 10) * ratio);
    }
    return null;
  })();

  const tabCls = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-xs font-medium transition ${
      active
        ? "bg-accent text-accent-fg shadow-xs"
        : "border border-line bg-surface text-muted hover:bg-card hover:text-fg"
    }`;

  const toolBtnCls = (active = false) =>
    `inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-1.5 text-xs font-semibold transition disabled:opacity-40 ${
      active
        ? "border-gold/70 bg-gold/15 text-link"
        : "border-transparent bg-transparent text-fg/85 hover:border-line hover:bg-card"
    }`;

  const chipBtnCls = (active = false) =>
    `rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
      active
        ? "border-gold bg-gold/15 text-link"
        : "border-line bg-surface text-fg/85 hover:border-fg/40 hover:bg-card"
    }`;

  return (
    <div className="relative space-y-3">
      {/* Đồng bộ giá trị Markdown cho form submit */}
      <textarea
        name={name}
        value={markdown}
        readOnly
        required={required}
        maxLength={maxLength}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute h-px w-px opacity-0"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-label="Chọn ảnh chèn vào nội dung"
      />

      {/* Hàng tiêu đề & chuyển chế độ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hint ? <div className="text-xs leading-relaxed text-muted sm:text-sm">{hint}</div> : <span />}
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Chế độ soạn thảo nội dung">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "visual"}
            onClick={() => setMode("visual")}
            className={tabCls(mode === "visual")}
          >
            Trực quan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "markdown"}
            onClick={() => setMode("markdown")}
            className={tabCls(mode === "markdown")}
          >
            Markdown
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            onClick={() => setMode("preview")}
            className={tabCls(mode === "preview")}
          >
            Xem trước
          </button>
        </div>
      </div>

      {/* Khung Editor chính */}
      <div
        className={`overflow-hidden rounded-xl border bg-bg transition ${
          isDragOver ? "border-gold ring-2 ring-gold/30" : "border-line"
        }`}
      >
        {/* Thanh công cụ chính chia nhóm rõ ràng */}
        {mode !== "preview" && (
          <div
            role="toolbar"
            aria-label="Công cụ định dạng nội dung"
            className="flex flex-wrap items-center gap-1 border-b border-line bg-surface/95 px-2.5 py-2"
          >
            {/* Nhóm 1: Lịch sử */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Hoàn tác và làm lại">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!historyMeta.canUndo}
                title="Hoàn tác (Ctrl+Z)"
                aria-label="Hoàn tác"
                className={toolBtnCls(false)}
              >
                ↶
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!historyMeta.canRedo}
                title="Làm lại (Ctrl+Y)"
                aria-label="Làm lại"
                className={toolBtnCls(false)}
              >
                ↷
              </button>
            </div>

            {mode === "visual" && (
              <>
                <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />

                {/* Nhóm 2: Định dạng văn bản */}
                <div className="flex items-center gap-0.5" role="group" aria-label="Định dạng văn bản">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleBlockTag("p")}
                    title="Đoạn văn thường"
                    aria-label="Đoạn văn"
                    className={toolBtnCls(!activeFormats.h2 && !activeFormats.h3 && !activeFormats.blockquote && !activeFormats.pre)}
                  >
                    P
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleBlockTag("h2")}
                    title="Tiêu đề H2"
                    aria-label="Tiêu đề H2"
                    className={toolBtnCls(activeFormats.h2)}
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleBlockTag("h3")}
                    title="Tiêu đề H3"
                    aria-label="Tiêu đề H3"
                    className={toolBtnCls(activeFormats.h3)}
                  >
                    H3
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execInline("bold")}
                    title="In đậm (Ctrl+B)"
                    aria-label="In đậm"
                    aria-pressed={activeFormats.bold}
                    className={toolBtnCls(activeFormats.bold)}
                  >
                    <strong>B</strong>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execInline("italic")}
                    title="In nghiêng (Ctrl+I)"
                    aria-label="In nghiêng"
                    aria-pressed={activeFormats.italic}
                    className={toolBtnCls(activeFormats.italic)}
                  >
                    <em>I</em>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execInline("strikeThrough")}
                    title="Gạch ngang chữ"
                    aria-label="Gạch ngang"
                    aria-pressed={activeFormats.strikeThrough}
                    className={toolBtnCls(activeFormats.strikeThrough)}
                  >
                    <span className="line-through">S</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleInlineCode}
                    title="Mã nội tuyến"
                    aria-label="Mã nội tuyến"
                    className={`${toolBtnCls(false)} font-mono`}
                  >
                    {"<>"}
                  </button>
                </div>

                <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />

                {/* Nhóm 3: Căn lề văn bản */}
                <div className="flex items-center gap-0.5" role="group" aria-label="Căn lề văn bản">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextAlign("left")}
                    title="Căn trái"
                    aria-label="Căn trái"
                    aria-pressed={activeFormats.align === "left"}
                    className={toolBtnCls(activeFormats.align === "left")}
                  >
                    <AlignLeftIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextAlign("center")}
                    title="Căn giữa"
                    aria-label="Căn giữa"
                    aria-pressed={activeFormats.align === "center"}
                    className={toolBtnCls(activeFormats.align === "center")}
                  >
                    <AlignCenterIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextAlign("right")}
                    title="Căn phải"
                    aria-label="Căn phải"
                    aria-pressed={activeFormats.align === "right"}
                    className={toolBtnCls(activeFormats.align === "right")}
                  >
                    <AlignRightIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextAlign("justify")}
                    title="Căn đều hai bên"
                    aria-label="Căn đều hai bên"
                    aria-pressed={activeFormats.align === "justify"}
                    className={toolBtnCls(activeFormats.align === "justify")}
                  >
                    <AlignJustifyIcon />
                  </button>
                </div>

                <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />

                {/* Nhóm 4: Danh sách, blockquote & khối mã */}
                <div className="flex items-center gap-0.5" role="group" aria-label="Danh sách và trích dẫn">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execInline("insertUnorderedList")}
                    title="Danh sách không thứ tự"
                    aria-label="Danh sách không thứ tự"
                    aria-pressed={activeFormats.ul}
                    className={toolBtnCls(activeFormats.ul)}
                  >
                    <BulletListIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execInline("insertOrderedList")}
                    title="Danh sách có thứ tự"
                    aria-label="Danh sách có thứ tự"
                    aria-pressed={activeFormats.ol}
                    className={toolBtnCls(activeFormats.ol)}
                  >
                    <NumberListIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleBlockTag("blockquote")}
                    title="Trích dẫn"
                    aria-label="Trích dẫn"
                    aria-pressed={activeFormats.blockquote}
                    className={toolBtnCls(activeFormats.blockquote)}
                  >
                    <QuoteIcon />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleBlockTag("pre")}
                    title="Khối mã"
                    aria-label="Khối mã"
                    aria-pressed={activeFormats.pre}
                    className={toolBtnCls(activeFormats.pre)}
                  >
                    <CodeBlockIcon />
                  </button>
                </div>

                <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />

                {/* Nhóm 5: Liên kết */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={openLinkDialog}
                  title="Chèn liên kết (Ctrl+K)"
                  aria-label="Chèn liên kết"
                  aria-pressed={Boolean(linkDialog)}
                  className={toolBtnCls(Boolean(linkDialog))}
                >
                  <LinkIcon />
                </button>
              </>
            )}

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />

            {/* Nhóm 6: Chèn ảnh */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleOpenImagePicker}
              disabled={uploadingCount > 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gold/50 bg-gold/12 px-2.5 text-xs font-semibold text-link transition hover:bg-gold/20 disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="8.5" cy="9.5" r="1.5" />
                <path d="m21 15-4.5-4.5L7 20" />
              </svg>
              <span>{uploadingCount > 0 ? `Đang tải (${uploadingCount})...` : "Chèn ảnh"}</span>
            </button>
          </div>
        )}

        {/* Thanh nhập Liên kết */}
        {linkDialog && mode === "visual" && (
          <div className="flex flex-wrap items-end gap-2.5 border-b border-line bg-card/50 px-3.5 py-3 text-xs">
            <label className="min-w-[180px] flex-1">
              <span className="mb-1 block font-medium text-muted">Đường dẫn (URL)</span>
              <input
                type="url"
                value={linkDialog.url}
                onChange={(e) => setLinkDialog({ ...linkDialog, url: e.target.value })}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-line bg-bg px-3 py-1.5 text-sm text-fg outline-none focus:border-gold"
              />
            </label>
            <label className="min-w-[150px] flex-1">
              <span className="mb-1 block font-medium text-muted">Văn bản hiển thị</span>
              <input
                type="text"
                value={linkDialog.text}
                onChange={(e) => setLinkDialog({ ...linkDialog, text: e.target.value })}
                placeholder="Tên liên kết"
                className="w-full rounded-lg border border-line bg-bg px-3 py-1.5 text-sm text-fg outline-none focus:border-gold"
              />
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={applyLink}
                className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg hover:opacity-90"
              >
                Chèn liên kết
              </button>
              <button
                type="button"
                onClick={() => setLinkDialog(null)}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-muted hover:text-fg"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {/* Bảng điều khiển riêng khi chọn một ảnh: Căn chỉnh, Kích thước nhanh, Nhập px/%, Đặt lại, Alt & Caption */}
        {editingImage && mode === "visual" && (
          <div
            role="region"
            aria-label="Tùy chỉnh hình ảnh đang chọn"
            className="space-y-3 border-b border-line bg-card/55 px-3.5 py-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg">
                Tùy chỉnh ảnh đang chọn{" "}
                <span className="font-normal text-muted">
                  (kéo 4 góc ảnh hoặc chọn kích thước bên dưới)
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  clearSelectedFigure();
                  setEditingImage(null);
                }}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:text-fg"
              >
                Đóng bảng ảnh
              </button>
            </div>

            {/* Hàng 1: Căn chỉnh ảnh + Kích thước nhanh + Nhập px/% + Đặt lại */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              {/* Căn chỉnh ảnh */}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Căn chỉnh hình ảnh">
                <span className="text-muted">Vị trí:</span>
                <button
                  type="button"
                  onClick={() => handleImageAlignChange("left")}
                  aria-pressed={editingImage.align === "left"}
                  className={chipBtnCls(editingImage.align === "left")}
                >
                  Ảnh trái
                </button>
                <button
                  type="button"
                  onClick={() => handleImageAlignChange("center")}
                  aria-pressed={editingImage.align === "center"}
                  className={chipBtnCls(editingImage.align === "center")}
                >
                  Ảnh giữa
                </button>
                <button
                  type="button"
                  onClick={() => handleImageAlignChange("right")}
                  aria-pressed={editingImage.align === "right"}
                  className={chipBtnCls(editingImage.align === "right")}
                >
                  Ảnh phải
                </button>
              </div>

              {/* Kích thước nhanh */}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kích thước nhanh">
                <span className="text-muted">Nhanh:</span>
                {WIDTH_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleImagePresetWidth(preset)}
                    aria-pressed={editingImage.width === preset}
                    className={chipBtnCls(editingImage.width === preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {/* Nhập kích thước chính xác px / % */}
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="sr-only" htmlFor="rte-img-width-input">Chiều rộng ảnh</label>
                <input
                  id="rte-img-width-input"
                  type="number"
                  min={editingImage.sizeInputUnit === "%" ? 10 : 80}
                  max={editingImage.sizeInputUnit === "%" ? 100 : 1600}
                  placeholder={editingImage.sizeInputUnit === "%" ? "10–100" : "80–1600"}
                  value={editingImage.sizeInputValue}
                  onChange={(e) => setEditingImage({ ...editingImage, sizeInputValue: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyExactImageSize();
                    }
                  }}
                  className="w-24 rounded-lg border border-line bg-bg px-2.5 py-1 text-xs text-fg outline-none focus:border-gold"
                />
                <label className="sr-only" htmlFor="rte-img-unit-select">Đơn vị kích thước ảnh</label>
                <select
                  id="rte-img-unit-select"
                  value={editingImage.sizeInputUnit}
                  onChange={(e) =>
                    setEditingImage({
                      ...editingImage,
                      sizeInputUnit: e.target.value === "px" ? "px" : "%",
                    })
                  }
                  className="rounded-lg border border-line bg-bg px-2 py-1 text-xs text-fg outline-none focus:border-gold"
                >
                  <option value="%">%</option>
                  <option value="px">px</option>
                </select>
                <button
                  type="button"
                  onClick={handleApplyExactImageSize}
                  className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-accent-fg hover:opacity-90"
                >
                  Áp dụng
                </button>
                <button
                  type="button"
                  onClick={handleResetImageSize}
                  className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:border-fg/40 hover:text-fg"
                >
                  Đặt lại mặc định
                </button>
                {estimatedHeightPx !== null && (
                  <span className="font-mono text-[11px] text-muted">
                    (cao ~{estimatedHeightPx}px)
                  </span>
                )}
              </div>
            </div>

            {/* Hàng 2: Alt text & Chú thích */}
            <div className="flex flex-wrap items-end gap-2.5 border-t border-line/70 pt-2.5">
              <label className="min-w-[170px] flex-1">
                <span className="mb-1 block font-medium text-muted">Alt text (mô tả ảnh)</span>
                <input
                  type="text"
                  maxLength={200}
                  value={editingImage.alt}
                  onChange={(e) => setEditingImage({ ...editingImage, alt: e.target.value })}
                  placeholder="Ví dụ: Hoàng hôn tại bãi biển Phú Quốc"
                  className="w-full rounded-lg border border-line bg-bg px-3 py-1.5 text-sm text-fg outline-none focus:border-gold"
                />
              </label>
              <label className="min-w-[170px] flex-1">
                <span className="mb-1 block font-medium text-muted">Chú thích hiển thị dưới ảnh</span>
                <input
                  type="text"
                  maxLength={240}
                  value={editingImage.caption}
                  onChange={(e) => setEditingImage({ ...editingImage, caption: e.target.value })}
                  placeholder="Ví dụ: Ảnh chụp lúc 17h30 tại Sunset Sanato"
                  className="w-full rounded-lg border border-line bg-bg px-3 py-1.5 text-sm text-fg outline-none focus:border-gold"
                />
              </label>
              <button
                type="button"
                onClick={saveImageMeta}
                className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg hover:opacity-90"
              >
                Lưu mô tả
              </button>
            </div>
          </div>
        )}

        {/* Thông báo lỗi */}
        {errorMsg && (
          <div role="alert" className="flex items-center justify-between gap-3 border-b border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold underline">
              Đóng
            </button>
          </div>
        )}

        {/* Chế độ 1: Soạn thảo trực quan WYSIWYG */}
        {mode === "visual" && (
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Trình soạn thảo nội dung trực quan"
            data-placeholder={placeholder}
            onFocus={() => {
              try {
                document.execCommand("defaultParagraphSeparator", false, "p");
              } catch {
                // Không bắt buộc trên mọi trình duyệt
              }
            }}
            onInput={() => {
              if (!isComposingRef.current) syncFromDom(false);
            }}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
              syncFromDom(false);
            }}
            onKeyUp={() => {
              saveSelection();
              updateToolbarState();
            }}
            onMouseUp={() => {
              saveSelection();
              updateToolbarState();
            }}
            onBlur={() => {
              saveSelection();
              syncFromDom(true);
            }}
            onPointerDown={handlePointerDown}
            onClick={handleEditorClick}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onDragOver={(e) => {
              if (Array.from(e.dataTransfer?.types ?? []).includes("Files")) {
                e.preventDefault();
                setIsDragOver(true);
              }
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className="md rte-surface px-4 py-4 sm:px-6 sm:py-5"
          />
        )}

        {/* Chế độ 2: Markdown thô */}
        {mode === "markdown" && (
          <div className="p-3 sm:p-4">
            <textarea
              value={markdown}
              onChange={(e) => {
                setMarkdown(e.target.value);
                pushHistory(e.target.value, false);
              }}
              maxLength={maxLength}
              rows={rows}
              aria-label="Nội dung Markdown"
              className={`${textareaClassName} font-mono text-sm leading-relaxed`}
            />
          </div>
        )}

        {/* Chế độ 3: Xem trước giống trang xuất bản */}
        {mode === "preview" && (
          <div className="min-h-[360px] p-4 sm:p-6">
            <p className="mb-4 border-b border-line pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Xem trước giống trang xuất bản
            </p>
            {markdown.trim() ? (
              <Markdown>{markdown}</Markdown>
            ) : (
              <p className="text-sm text-muted">Chưa có nội dung để xem trước.</p>
            )}
          </div>
        )}

        {/* Chân khung editor */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 bg-surface/60 px-4 py-2 text-[11px] text-muted">
          <span>
            Nhấp vào ảnh để căn trái/giữa/phải, kéo 4 góc hoặc nhập kích thước (px/%). Kéo thả hoặc dán ảnh trực tiếp.
          </span>
          <span>
            {wordCount.toLocaleString("vi-VN")} từ · {markdown.length.toLocaleString("vi-VN")}
            {maxLength ? ` / ${maxLength.toLocaleString("vi-VN")}` : ""} ký tự
          </span>
        </div>
      </div>
    </div>
  );
}
