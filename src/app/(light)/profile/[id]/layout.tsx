import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/kit";
import { FollowButton } from "@/components/discovery-community/FollowButton";
import { ProfileTabs } from "@/components/discovery-community/ProfileTabs";
import styles from "@/components/discovery-community/Profile.module.css";
import { getCurrentUser } from "@/lib/auth";
import { getPublicProfile } from "@/lib/users";
import { getProfileSettings } from "@/lib/profile";
import { followCounts,isFollowing } from "@/lib/community";
import { publicCommunityPostCount } from "@/lib/discovery-community/read";
import { UUID } from "@/lib/discovery-community/model";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";
import { isBlockedEither } from "@/lib/community-privacy";
import { ProfileMessageButton } from "@/components/messages/ProfileMessageButton";
export const dynamic="force-dynamic";
export default async function ProfileLayout({params,children}:{params:Promise<{id:string}>;children:React.ReactNode}){
  const{id}=await params;if(!UUID.test(id))notFound();const profile=await getPublicProfile(id);if(!profile)notFound();const language=await getLanguage();const me=await getCurrentUser(),own=me?.id===id;if(me&&!own&&await isBlockedEither(me.id,id))notFound();
  const[counts,following,followsViewer,media,postCount]=await Promise.all([followCounts(id),me&&!own?isFollowing(me.id,id):false,me&&!own?isFollowing(id,me.id):false,getProfileSettings(id),publicCommunityPostCount(id).catch(()=>null)]);
  return <div className={styles.shell}><section className={styles.hero} aria-label={`${tr(language,"Hồ sơ","Profile")} ${profile.displayName}`}><div className={styles.cover}>{media?.coverUrl&&<img src={media.coverUrl} alt={`${tr(language,"Ảnh bìa của","Cover photo of")} ${profile.displayName}`} width={1800} height={600}/>}</div><div className={styles.identity}><div className={styles.identityTop}><div className={styles.avatar}><Avatar name={profile.displayName} url={profile.avatarUrl} size={128}/></div><div className={styles.actions}>{own?<><Link href="/account" className={`${styles.button} ${styles.primary}`}>{tr(language,"Chỉnh sửa hồ sơ","Edit profile")}</Link><Link href="/account/discovery" className={styles.button}>{tr(language,"Quản lý bài viết","Manage posts")}</Link></>:<><FollowButton key={me?.id??"guest"} targetId={id} name={profile.displayName} viewerId={me?.id} following={following} followsViewer={followsViewer} returnTo={`/profile/${id}`}/>{me&&<ProfileMessageButton targetId={id}/>}</>}</div></div><h1 className={`${styles.name} font-display`}>{profile.displayName}</h1><p className={styles.bio}>{profile.bio||tr(language,"Thành viên chưa thêm giới thiệu.","This member has not added a bio yet.")}</p><div className={styles.stats}><Link href={`/profile/${id}`}><strong>{postCount??"—"}</strong> {tr(language,"bài viết công khai","public posts")}</Link><Link href={`/profile/${id}/followers`}><strong>{counts.followers}</strong> {tr(language,"người theo dõi","followers")}</Link><Link href={`/profile/${id}/following`}><strong>{counts.following}</strong> {tr(language,"đang theo dõi","following")}</Link>{own&&<span>{tr(language,"Hồ sơ của bạn","Your profile")}</span>}</div></div><ProfileTabs id={id}/></section><div className={styles.content}>{children}</div></div>;
}
