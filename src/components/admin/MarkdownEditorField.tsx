"use client";

import { RichTextEditor } from "@/components/editor/RichTextEditor";

export function MarkdownEditorField({
  name = "content",
  defaultValue = "",
  required = false,
  maxLength,
  rows = 24,
  textareaClassName,
  hint,
  uploadScope = "blog",
}: {
  name?: string;
  defaultValue?: string;
  required?: boolean;
  maxLength?: number;
  rows?: number;
  textareaClassName: string;
  hint?: React.ReactNode;
  uploadScope?: "post" | "blog";
}) {
  return (
    <RichTextEditor
      name={name}
      defaultValue={defaultValue}
      required={required}
      maxLength={maxLength}
      rows={rows}
      textareaClassName={textareaClassName}
      hint={hint}
      uploadScope={uploadScope}
    />
  );
}
