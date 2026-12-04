import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MarkdownEditorField } from "@/components/admin/MarkdownEditorField";
import { inputCls, btnPrimary, btnOutline } from "@/components/ui/kit";
import { BLOG_STATE_LABEL, type BlogTopic } from "@/lib/blog-policy";
import type { BlogRecord } from "@/lib/blog-read";
import { deleteBlogAction, saveBlogAction } from "@/app/(light)/account/blog/actions";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export async function BlogEditor({ record, topics, admin = false }: { record?: BlogRecord; topics: BlogTopic[]; admin?: boolean }) {
  const post = record?.post;
  const l = await getLanguage();
  return <div className="space-y-6">
    {record && <p className="break-words rounded-lg border border-line bg-card p-4 text-sm">{BLOG_STATE_LABEL[record.state]} · Phiên bản {record.revision}{record.reviewNote ? ` · ${record.reviewNote}` : ""}</p>}
    <form action={saveBlogAction} className="space-y-5">
      {record && <><input type="hidden" name="id" value={post?.id} /><input type="hidden" name="revision" value={record.revision} /></>}
      <label className="block text-sm">{tr(l,"Tiêu đề","Title")}<input name="title" required maxLength={200} defaultValue={post?.title} className={`${inputCls} mt-2`} /></label>
      <label className="block text-sm">
        <span className="font-medium">{tr(l,"Chủ đề Blog","Blog topic")} <span className="text-danger">*</span></span>
        <select name="topicId" required defaultValue={record?.topic?.id ?? ""} className={`${inputCls} mt-2`}>
          <option value="">-- {tr(l,"Chọn chủ đề Blog phù hợp","Choose a Blog topic")} --</option>
          {record?.topic && !topics.some((t) => t.id === record.topic?.id) && <option value={record.topic.id}>{record.topic.name} — không còn khả dụng, hãy chọn lại</option>}
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}{!t.isVisible ? " (ẩn)" : ""}</option>)}
        </select>
        <span className="mt-1.5 block text-xs text-muted">{tr(l,"Cả Thành viên và Admin đều cần chọn một chủ đề chính. Tag bên dưới là từ khóa bổ sung, không thay thế chủ đề.","Members and Admins must choose a primary topic. Tags are additional keywords and do not replace the topic.")}</span>
      </label>
      <label className="block text-sm">{tr(l,"Mô tả ngắn","Short description")}<textarea name="summary" maxLength={500} rows={3} defaultValue={post?.summary ?? ""} className={`${inputCls} mt-2`} /></label>
      <label className="block text-sm">{tr(l,"Tag (tối đa 8, cách nhau bằng dấu phẩy)","Tags (up to 8, comma-separated)")}<input name="tags" maxLength={320} defaultValue={post?.tags.map((t) => t.name).join(", ")} className={`${inputCls} mt-2`} /></label>
      {post?.coverFile && <div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/uploads/${post.coverFile}`} alt={tr(l,"Ảnh bìa hiện tại","Current cover")} className="max-h-48 rounded-lg" /><label className="mt-2 block text-sm"><input name="removeCover" type="checkbox" /> {tr(l,"Bỏ ảnh bìa khỏi bài","Remove cover from post")}</label></div>}
      <label className="block text-sm">{tr(l,"Ảnh bìa (JPG/PNG/WebP, tối đa 5MB)","Cover (JPG/PNG/WebP, max 5MB)")}<input type="file" name="cover" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full min-w-0 text-sm" /></label>
      <div className="block text-sm">
        <p className="mb-2 font-medium">{tr(l,"Nội dung bài viết","Post content")}</p>
        <MarkdownEditorField
          name="content"
          defaultValue={post?.content ?? ""}
          maxLength={200000}
          rows={18}
          textareaClassName={inputCls}
          uploadScope="blog"
          hint={tr(l,"Soạn văn bản trực quan, chèn nhiều ảnh minh họa xen kẽ đoạn văn, kéo thả hoặc dán ảnh trực tiếp; có thể chuyển sang tab Markdown hoặc Xem trước bất kỳ lúc nào.","Compose visually, insert illustrations between paragraphs, drag or paste images, and switch to Markdown or Preview at any time.")}
        />
      </div>
      <p className="text-sm text-muted">{tr(l,"Sửa bài đã đăng sẽ đưa nội dung về nháp/chờ duyệt. Slug giữ nguyên. Mỗi User tối đa 20 lần lưu/gửi và 6 ảnh bìa trong 15 phút.","Editing a published post returns it to draft/review. The slug stays the same. Each user may save/submit up to 20 times and upload 6 covers per 15 minutes.")}</p>
      <div className="flex flex-wrap gap-3">
        <button name="intent" value="draft" className={btnOutline}>{tr(l,"Lưu nháp","Save draft")}</button>
        <button name="intent" value="submit" className={btnPrimary}>{tr(l,"Gửi duyệt","Submit for review")}</button>
        {admin && <button name="intent" value="publish" className={btnPrimary}>{tr(l,"Xuất bản (Admin)","Publish (Admin)")}</button>}
        {record?.state === "published" && <Link href={`/documents/blog/${post?.slug}`} className={btnOutline}>{tr(l,"Xem bài công khai","View public post")}</Link>}
      </div>
    </form>
    {record && <form action={deleteBlogAction} className="border-t border-line pt-5"><input type="hidden" name="id" value={post?.id} /><input type="hidden" name="revision" value={record.revision} /><ConfirmButton message={tr(l,"Xóa mềm bài này? Bài sẽ ngừng công khai, dữ liệu và ảnh vẫn được giữ.","Soft-delete this post? It will leave public listings while data and media are retained.")} className="text-sm text-danger underline">{tr(l,"Xóa bài viết","Delete post")}</ConfirmButton></form>}
  </div>;
}
