import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { discoveryLoginHref, DiscoveryIcon } from "@/components/discovery-community/DiscoveryUI";
import { StrangerChatClient } from "./StrangerChatClient";

export const dynamic = "force-dynamic";
export default async function StrangerChatPage() {
  const user = await getCurrentUser();
  if (!user) return <main data-stranger-chat-page className="mx-auto max-w-2xl px-5 py-16"><h1 className="text-3xl font-semibold text-fg">Chat với người lạ</h1><p className="mt-3 text-muted">Đăng nhập để tham gia Stranger Chat.</p><Link className="mt-6 inline-flex rounded-full bg-link px-5 py-3 font-semibold text-white" href={discoveryLoginHref("/discovery/stranger-chat")}>Đăng nhập</Link></main>;
  return <main data-stranger-chat-page className="mx-auto flex h-[calc(100dvh-5rem)] min-h-0 w-full max-w-7xl flex-col overflow-hidden px-4 py-3 sm:px-6 sm:py-4"><div className="mb-3 flex flex-none items-center gap-3"><Link href="/discovery" aria-label="Quay lại Discovery" className="grid h-9 w-9 place-items-center rounded-full border border-line text-link hover:bg-card"><DiscoveryIcon name="arrow" /></Link><h1 className="text-lg font-semibold text-fg">Chat với người lạ</h1></div><div className="min-h-0 flex-1"><StrangerChatClient /></div></main>;
}
