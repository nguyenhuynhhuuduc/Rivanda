import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { btnOutline, btnPrimary, inputCls } from "@/components/ui/kit";
import { requireUser } from "@/lib/auth";
import { listPhotos, PHOTO_STATUS_LABEL, thumbOf } from "@/lib/discovery";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { deleteOwnPhotoAction, submitPhotoAction } from "../actions";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nội dung của tôi" };

export default async function MyContentPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireUser("/account/content");
  const [sp, { photos }] = await Promise.all([searchParams, listPhotos({ uploaderId: user.id, limit: 100 })]);
  const canSubmit = can(user.role, "content.submit");
  const l = await getLanguage();

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-display text-2xl font-bold">{tr(l,"Nội dung của tôi","My content")}</h2>
        {sp.ok && <p role="status" className="mt-4 rounded-md bg-card px-4 py-3 text-sm">{sp.ok}</p>}
        {sp.error && <p role="alert" className="mt-4 rounded-md bg-danger/100/10 px-4 py-3 text-sm text-danger">{sp.error}</p>}
      </div>

      {canSubmit && (
        <section className="max-w-xl rounded-md border border-line p-6">
          <h3 className="font-display text-xl font-bold">{tr(l,"Gửi ảnh để chờ duyệt","Submit photos for review")}</h3>
          <p className="mt-1 text-sm text-muted">{tr(l,"Ảnh chỉ hiện công khai sau khi người kiểm duyệt chấp nhận.","Photos become public only after moderator approval.")}</p>
          <form action={submitPhotoAction} className="mt-5 space-y-4">
            <input type="file" name="images" multiple required accept="image/jpeg,image/png,image/webp" aria-label={tr(l,"Chọn ảnh","Choose photos")} className="block w-full text-sm" />
            <input name="title" maxLength={160} placeholder={tr(l,"Tiêu đề (áp dụng cho các ảnh vừa chọn)","Title (applies to selected photos)")} className={inputCls} />
            <textarea name="caption" rows={2} maxLength={500} placeholder={tr(l,"Mô tả","Description")} className={inputCls} />
            <input name="locationName" maxLength={160} placeholder={tr(l,"Địa điểm","Location")} className={inputCls} />
            <input name="tags" maxLength={200} placeholder={tr(l,"Thẻ, cách nhau bằng dấu phẩy","Tags, separated by commas")} className={inputCls} />
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="rights" required className="mt-1" /> {tr(l,"Tôi xác nhận đây là ảnh của tôi hoặc tôi có quyền sử dụng, và đồng ý với","I confirm that I own or may use these photos and agree to the")} <Link href="/terms" className="text-link underline">{tr(l,"điều khoản","terms")}</Link>.</label>
            <button className={btnPrimary}>{tr(l,"Gửi ảnh","Submit photos")}</button>
          </form>
        </section>
      )}

      <section>
        <h3 className="mb-4 font-display text-xl font-bold">{tr(l,"Ảnh đã gửi","Submitted photos")} ({photos.length})</h3>
        {photos.length === 0 ? <p className="text-muted">{tr(l,"Chưa có ảnh nào.","No photos yet.")}</p> : (
          <ul className="space-y-4">
            {photos.map((p) => (
              <li key={p.id} className="flex gap-4 rounded-md border border-line p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbOf(p)} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded object-cover" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{p.title || p.caption || tr(l,"(không có chú thích)","(no caption)")}</p>
                  <p className="mt-1 text-muted">{PHOTO_STATUS_LABEL[p.status]} · {formatDate(p.createdAt)}</p>
                  {p.status === "rejected" && p.reviewNote && <p className="mt-1 text-danger">{tr(l,"Lý do:","Reason:")} {p.reviewNote}</p>}
                  <div className="mt-2 flex gap-3">
                    {p.status === "published" && <Link href={`/journeystory/photos/${p.id}`} className={`${btnOutline} !py-1.5`}>{tr(l,"Xem","View")}</Link>}
                    <form action={deleteOwnPhotoAction.bind(null, p.id)}>
                      <ConfirmButton message={tr(l,"Xóa ảnh này vĩnh viễn?","Delete this photo permanently?")} className="text-muted hover:text-danger">{tr(l,"Xóa","Delete")}</ConfirmButton>
                    </form>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
