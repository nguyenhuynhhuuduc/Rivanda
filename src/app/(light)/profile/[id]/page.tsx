import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PhotoGrid } from "@/components/site/PhotoTile";
import { Empty,SectionHeading } from "@/components/ui/kit";
import { ProfilePosts } from "@/components/discovery-community/ProfilePosts";
import styles from "@/components/discovery-community/Profile.module.css";
import { getCurrentUser } from "@/lib/auth";
import { getPublicProfile } from "@/lib/users";
import { listPhotos,PUBLIC } from "@/lib/discovery";
import { UUID } from "@/lib/discovery-community/model";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/permissions";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";
import { canViewProfile } from "@/lib/community-privacy";
export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{const{id}=await params;if(!UUID.test(id))return{title:"Thành viên"};const me=await getCurrentUser();if(!(await canViewProfile(id,me)))return{title:"Thành viên"};const p=await getPublicProfile(id);return{title:p?.displayName??"Thành viên"};}
export default async function ProfilePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{cursor?:string}>}){
 const{id}=await params;if(!UUID.test(id))notFound();const profile=await getPublicProfile(id);if(!profile)notFound();const language=await getLanguage();const me=await getCurrentUser();if(!(await canViewProfile(id,me)))notFound();const{cursor}=await searchParams,{photos}=await listPhotos({statuses:PUBLIC,uploaderId:id,limit:48});
 return <><div className={styles.columns}><ProfilePosts id={id} own={me?.id===id} cursor={cursor}/><aside className={styles.intro} aria-label={tr(language,"Giới thiệu thành viên","Member introduction")}><h2>{tr(language,"Đôi nét về","About")} {profile.firstName}</h2><p className={styles.meta}>{profile.bio||tr(language,"Thành viên chưa thêm giới thiệu.","This member has not added a bio yet.")}</p><p className={`${styles.meta} mt-3`}>{ROLE_LABEL[profile.role]}<br/>{tr(language,"Tham gia","Joined")} {formatDate(profile.createdAt)}</p><Link href={`/profile/${id}/about`} className={styles.introLink}>{tr(language,"Xem giới thiệu","View introduction")} →</Link></aside></div><section className="mt-10"><SectionHeading eyebrow={tr(language,"Khoảnh khắc","Moments")} title={tr(language,"Ảnh đã chia sẻ","Shared photos")}/>{photos.length?<PhotoGrid photos={photos}/>:<Empty>{tr(language,"Thành viên này chưa đăng ảnh nào.","This member has not shared photos yet.")}</Empty>}</section></>;
}
