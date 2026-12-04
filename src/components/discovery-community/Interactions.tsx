"use client";
import Link from "next/link";
import { useActionState } from "react";
import { flagAction, reportAction, type InteractionState } from "@/app/(light)/discovery/interaction-actions";
import { btnOutline, inputCls } from "@/components/ui/kit";
import { HeartIcon, BookmarkIcon, CommentIcon } from "@/components/icons";
import { discoveryLoginHref } from "./DiscoveryUI";
import { SharePost } from "./SharePost";
import { useLanguage } from "@/lib/i18n-client";
import { tr } from "@/lib/i18n";
import styles from "./Discovery.module.css";

export function ActionFeedback({ state }: { state: InteractionState }) {
  const language = useLanguage();
  return <>{state.error && <p role="alert" className="mt-2 break-words text-xs text-fg">{state.error}</p>}{state.message && <p role="status" className="mt-2 break-words text-xs text-muted">{state.message}</p>}</>;
}

export function ReportForm({ kind, targetId }: { kind: "post" | "comment"; targetId: string }) {
  const language = useLanguage();
  const [state, action, pending] = useActionState(reportAction, {});
  return <details className="min-w-0 text-xs"><summary className="cursor-pointer rounded-lg px-2 py-2 text-muted hover:text-fg">{tr(language, "Báo cáo", "Report")} {kind === "post" ? tr(language, "bài viết", "post") : tr(language, "bình luận", "comment")}</summary><form action={action} className="mt-2 space-y-3 rounded-xl border border-line bg-bg p-4"><input name="kind" type="hidden" value={kind}/><input name="targetId" type="hidden" value={targetId}/><label className="block space-y-2"><span>{tr(language, "Lý do báo cáo", "Reason")}</span><textarea name="reason" required maxLength={500} rows={3} disabled={pending} className={inputCls}/></label><button disabled={pending} className={btnOutline}>{pending ? tr(language, "Đang gửi…", "Sending…") : tr(language, "Gửi báo cáo", "Send report")}</button><ActionFeedback state={state}/></form></details>;
}

export function SocialBar({ postId, likes, saves, comments, liked, saved, loggedIn, active, returnTo }: { postId: string; likes: number; saves: number; comments: number; liked: boolean; saved: boolean; loggedIn: boolean; active: boolean; returnTo?: string }) {
  const language = useLanguage();
  const [state, action, pending] = useActionState(flagAction, {});
  const login = discoveryLoginHref(returnTo ?? `/discovery/posts/${postId}`);
  return <div className="w-full min-w-0"><p className={styles.counts}>{likes} {tr(language, "lượt thích", "likes")} · {comments} {tr(language, "bình luận", "comments")} · {saves} {tr(language, "lượt lưu", "saves")}</p>{active ? <><div className={styles.actions}>{loggedIn ? <form action={action} className={styles.flagForm}><input name="postId" type="hidden" value={postId}/><button aria-pressed={liked} disabled={pending} name="operation" value={`like:${liked ? "off" : "on"}`} className={styles.action}><HeartIcon filled={liked}/>{liked ? tr(language, "Đã thích", "Liked") : tr(language, "Thích", "Like")}</button><button aria-pressed={saved} disabled={pending} name="operation" value={`save:${saved ? "off" : "on"}`} className={styles.action}><BookmarkIcon filled={saved}/>{saved ? tr(language, "Đã lưu", "Saved") : tr(language, "Lưu bài", "Save")}</button></form> : <><Link className={styles.action} href={login} aria-label={tr(language, "Đăng nhập để thích bài", "Log in to like this post")}><HeartIcon/>{tr(language, "Thích", "Like")}</Link><Link className={styles.action} href={login} aria-label={tr(language, "Đăng nhập để lưu bài", "Log in to save this post")}><BookmarkIcon/>{tr(language, "Lưu bài", "Save")}</Link></>}<Link href={loggedIn ? `/discovery/posts/${postId}#comments` : discoveryLoginHref(`/discovery/posts/${postId}#comments`)} className={styles.action}><CommentIcon/>{tr(language, "Bình luận", "Comment")}</Link><SharePost id={postId}/></div>{pending && <p role="status" className={styles.feedback}>{tr(language, "Đang cập nhật…", "Updating…")}</p>}<ActionFeedback state={state}/>{loggedIn && <div className={styles.utility}><ReportForm kind="post" targetId={postId}/></div>}</> : <><p className="text-xs leading-6 text-muted">{tr(language, "Tương tác chỉ dành cho bài công khai đã đăng.", "Interactions are available only for published public posts.")}</p><SharePost id={postId}/></>}</div>;
}
