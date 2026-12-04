"use client";

import { useState } from "react";

type DeleteAction = (formData: FormData) => void | Promise<void>;

export function DeleteMemberButton({
  id,
  name,
  email,
  action,
}: {
  id: string;
  name: string;
  email: string;
  action: DeleteAction;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  return (
    <>
      <button
        type="button"
        aria-label={`Xóa tài khoản ${name || email}`}
        title="Xóa tài khoản Member"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/30 text-danger transition hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
        onClick={() => { setConfirmation(""); setOpen(true); }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby={`delete-member-${id}`} className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h2 id={`delete-member-${id}`} className="text-lg font-semibold text-foreground">Xóa vĩnh viễn tài khoản Member?</h2>
            <p className="mt-3 text-sm text-muted">Thao tác này không thể hoàn tác.</p>
            <dl className="mt-4 space-y-2 rounded-xl border border-line bg-muted/5 p-4 text-sm">
              <div className="flex gap-2"><dt className="font-medium text-muted">Tên:</dt><dd className="text-foreground">{name || "Chưa đặt tên"}</dd></div>
              <div className="flex gap-2"><dt className="font-medium text-muted">Email:</dt><dd className="break-all text-foreground">{email}</dd></div>
            </dl>
            <p className="mt-4 text-sm text-muted">Dữ liệu bị xóa: hồ sơ, phiên đăng nhập, OAuth identities, IP ảo, bài viết/ảnh/tài liệu và tương tác do tài khoản sở hữu. Nhật ký quản trị được giữ lại; dữ liệu của thành viên khác không bị xóa.</p>
            <form action={action} className="mt-5 space-y-4">
              <input type="hidden" name="id" value={id} />
              <label className="block text-sm font-medium text-foreground" htmlFor={`delete-confirm-${id}`}>Nhập <code className="rounded bg-muted/10 px-1">DELETE</code> để xác nhận</label>
              <input id={`delete-confirm-${id}`} name="confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" className="w-full rounded-lg border border-line bg-transparent px-3 py-2 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" className="rounded-lg border border-line px-4 py-2 text-sm" onClick={() => setOpen(false)}>Hủy</button>
                <button type="submit" disabled={confirmation !== "DELETE"} className="rounded-lg bg-danger px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">Xóa vĩnh viễn</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
