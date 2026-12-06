import { requirePermission } from "@/lib/auth";
import { aiConfig, aiReadiness, aiUsageStats, getAiConfig } from "@/lib/ai/config";
import { refreshAiKnowledgeAction, updateAiSettingsAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminAiPage() {
  await requirePermission("settings.manage");
  const config = await getAiConfig();
  const stats = await aiUsageStats();
  const readiness = aiReadiness(config);
  const base = aiConfig();
  const personalLabel = (value: number | null) => value === null || value === 0 ? "Không giới hạn" : `${value}/ngày`;
  const totalRemaining = !stats.available || config.dailySystemLimit === null ? "Không giới hạn" : `${Math.max(0, config.dailySystemLimit - stats.attempts)}`;
  const cards = [
    ["Trạng thái", readiness.ready ? "Sẵn sàng gọi provider" : config.enabled ? "Thiếu cấu hình provider" : "Đang tắt"],
    ["Provider", config.provider],
    ["Model", config.model],
    ["Guest quota", personalLabel(config.dailyGuestLimit)],
    ["Member quota", personalLabel(config.dailyMemberLimit)],
    ["Admin quota", personalLabel(config.dailyAdminLimit)],
    ["Tổng quota", personalLabel(config.dailySystemLimit)],
    ["API key", config.apiKeyConfigured ? "Đã cấu hình" : "Chưa cấu hình"],
    ["Nguồn cấu hình", config.settingsAvailable ? "Database" : "Environment / migration chưa áp dụng"],
  ];
  return <div className="space-y-6">
    <header><p className="text-xs font-semibold uppercase tracking-[.2em] text-link">AI Assistant</p><h1 className="mt-2 text-3xl font-bold">TheLiems AI</h1><p className="mt-2 max-w-2xl text-muted">Quản lý trợ lý đọc dữ liệu công khai. API key không bao giờ hiển thị trong giao diện.</p></header>
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map(([label, value]) => <div key={label} className="glass-panel rounded-2xl p-5"><p className="text-xs uppercase tracking-wide text-muted">{label}</p><p className="mt-2 font-semibold">{value}</p></div>)}</section>
    <section className="glass-panel rounded-2xl p-5"><h2 className="font-semibold text-fg">Thống kê hôm nay</h2><div className="mt-4 grid gap-4 sm:grid-cols-4"><div><p className="text-xs text-muted">Lượt thử</p><p className="mt-1 text-2xl font-bold">{stats.available ? stats.attempts : "—"}</p></div><div><p className="text-xs text-muted">Câu trả lời thành công</p><p className="mt-1 text-2xl font-bold">{stats.available ? stats.successes : "—"}</p></div><div><p className="text-xs text-muted">Lượt tổng còn lại</p><p className="mt-1 text-2xl font-bold">{totalRemaining}</p></div><div><p className="text-xs text-muted">Schema quota</p><p className="mt-1 font-semibold">{stats.available ? "Sẵn sàng" : "Chưa áp dụng migration 015"}</p></div></div></section>
    <section className="glass-panel rounded-2xl p-5"><h2 className="font-semibold text-fg">Cấu hình quota</h2><p className="mt-2 text-sm text-muted">Admin không bị giới hạn cá nhân mặc định. QA localhost cũng bỏ giới hạn cá nhân; rate limit hệ thống vẫn được giữ ở runtime.</p><form action={updateAiSettingsAction} className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm text-muted">Guest/ngày<input name="guest_daily_limit" type="number" min="1" max="100000" defaultValue={config.dailyGuestLimit || base.dailyGuestLimit} className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-fg" disabled={!config.settingsAvailable} /></label><label className="text-sm text-muted">Member/ngày<input name="member_daily_limit" type="number" min="1" max="100000" defaultValue={config.dailyMemberLimit || base.dailyMemberLimit} className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-fg" disabled={!config.settingsAvailable} /></label><label className="text-sm text-muted">Admin/ngày<input name="admin_daily_limit" type="number" min="1" max="100000" defaultValue={config.dailyAdminLimit ?? ""} disabled={!config.settingsAvailable} className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-fg" /></label><label className="flex items-end gap-2 pb-2 text-sm text-muted"><input name="admin_unlimited" type="checkbox" defaultChecked={config.dailyAdminLimit === null} disabled={!config.settingsAvailable} /> Admin không giới hạn</label><label className="text-sm text-muted">Tổng request/ngày<input name="system_daily_limit" type="number" min="1" max="1000000" defaultValue={config.dailySystemLimit ?? ""} className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-fg" disabled={!config.settingsAvailable} /></label><label className="flex items-end gap-2 pb-2 text-sm text-muted"><input name="enabled" type="checkbox" defaultChecked={config.enabled} disabled={!config.settingsAvailable} /> Bật trợ lý AI</label><label className="text-sm text-muted sm:col-span-2">Model đã xác minh<input name="model" readOnly defaultValue={config.model} className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-fg" disabled={!config.settingsAvailable} /></label><div className="sm:col-span-2"><button type="submit" disabled={!config.settingsAvailable} className="rounded-lg border border-line px-4 py-2 font-semibold text-fg disabled:cursor-not-allowed disabled:opacity-50">Lưu cấu hình</button>{!config.settingsAvailable && <p className="mt-2 text-sm text-muted">Cần áp dụng migration 015 trên QA trước khi lưu cấu hình database-backed.</p>}</div></form></section>
    <section className="glass-panel rounded-2xl p-5 text-sm text-muted"><h2 className="font-semibold text-fg">Phạm vi dữ liệu</h2><p className="mt-2">Chỉ truy xuất nội dung công khai đã xuất bản từ Home, JourneyStory, Blog, Cyber Lab và Discovery. Không đọc tin nhắn, Stranger Chat, draft, private media, token, nhật ký bảo mật hoặc dữ liệu xác thực.</p><p className="mt-3">Kiến thức được truy xuất theo thời gian thực nên thay đổi theo quyền và trạng thái xuất bản hiện tại.</p></section>
    <section className="glass-panel rounded-2xl p-5 text-sm text-muted"><h2 className="font-semibold text-fg">Nguồn kiến thức</h2><p className="mt-2">Không có chỉ mục nền cần đồng bộ: mỗi câu hỏi truy vấn lại dữ liệu công khai hiện tại và áp dụng lại quyền hiển thị.</p><form action={refreshAiKnowledgeAction} className="mt-4"><button type="submit" className="rounded-lg border border-line px-4 py-2 font-semibold text-fg hover:border-link">Làm mới nguồn công khai</button></form></section>
  </div>;
}
