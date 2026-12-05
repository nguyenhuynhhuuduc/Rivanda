import { requirePermission } from "@/lib/auth";
import { StrangerChatAdminClient } from "./StrangerChatAdminClient";

export const dynamic = "force-dynamic";

export default async function StrangerChatAdminPage() {
  await requirePermission("report.handle");
  return <div className="space-y-5"><h1 className="font-display text-3xl font-bold">Stranger Chat</h1><p className="text-sm leading-6 text-muted">Quản lý báo cáo, quy tắc và hạn chế Stranger Chat. Chỉ hiển thị bằng chứng tối thiểu liên quan tới báo cáo; không có trình xem toàn bộ cuộc trò chuyện.</p><StrangerChatAdminClient /></div>;
}
