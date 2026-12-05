import { requireUser } from "@/lib/auth";
import { communityPrivacySchemaReady, getCommunityPrivacy } from "@/lib/community-privacy";
import { updatePrivacyAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AccountPrivacyPage() {
  const user = await requireUser("/account/privacy");
  const ready = await communityPrivacySchemaReady();
  const privacy = ready ? await getCommunityPrivacy(user.id) : null;
  return <div className="max-w-2xl"><h1 className="font-display text-3xl font-bold">Quyền riêng tư cộng đồng</h1><p className="mt-2 text-sm leading-6 text-muted">Kiểm soát hồ sơ, theo dõi, tin nhắn và trạng thái online. Các thay đổi được kiểm tra phía server.</p>{!ready ? <p className="mt-6 rounded-xl border border-line p-4 text-sm text-muted">Tính năng sẽ khả dụng sau khi migration Community được bật.</p> : <form action={updatePrivacyAction} className="mt-6 space-y-5 rounded-2xl border border-line bg-surface p-5"><label className="block text-sm">Hồ sơ<select name="profileVisibility" defaultValue={privacy?.profileVisibility} className="mt-1 block w-full rounded-lg border border-line bg-card p-2"><option value="public">Công khai</option><option value="members">Thành viên</option><option value="private">Riêng tư</option></select></label><label className="block text-sm">Ai có thể nhắn tin<select name="allowMessages" defaultValue={privacy?.allowMessages} className="mt-1 block w-full rounded-lg border border-line bg-card p-2"><option value="mutual">Bạn bè (follow hai chiều)</option><option value="followers">Người đang theo dõi</option><option value="nobody">Không ai</option></select></label><label className="flex gap-2 text-sm"><input type="checkbox" name="allowFollow" defaultChecked={privacy?.allowFollow}/> Cho phép người khác theo dõi</label><label className="flex gap-2 text-sm"><input type="checkbox" name="showOnline" defaultChecked={privacy?.showOnline}/> Hiển thị trạng thái online</label><button className="rounded-lg bg-link px-4 py-2 font-semibold text-white">Lưu cài đặt</button></form>}</div>;
}
