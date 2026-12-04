"use client";
import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { readNotificationAction } from "@/app/(light)/account/notifications/actions";
import styles from "./Notifications.module.css";
import { useLanguage } from "@/lib/i18n-client";
import { tr } from "@/lib/i18n";
export function ReadNotification({id}:{id?:string}){
  const language = useLanguage();
  const[state,action,pending]=useActionState(readNotificationAction,{});
  return <form action={action}><input type="hidden" name="operation" value={id?"one":"all"}/>{id&&<input type="hidden" name="id" value={id}/>}<button disabled={pending} className={styles.button}>{pending?tr(language,"Đang cập nhật…","Updating…"):id?tr(language,"Đánh dấu đã đọc","Mark as read"):tr(language,"Đánh dấu tất cả đã đọc","Mark all as read")}</button>{state.error&&<p role="alert" className={styles.feedback}>{state.error}</p>}{state.message&&<p role="status" className={styles.feedback}>{state.message}</p>}</form>;
}
export function RefreshNotifications(){const router=useRouter(),[pending,start]=useTransition(),language=useLanguage();return <button className={styles.button} disabled={pending} onClick={()=>start(()=>router.refresh())}>{pending?tr(language,"Đang tải…","Loading…"):tr(language,"Làm mới","Refresh")}</button>;}
