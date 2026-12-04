"use client";
import { useState } from "react";
import { ShareIcon } from "@/components/icons";
import styles from "./Discovery.module.css";
import { useLanguage } from "@/lib/i18n-client";
import { tr } from "@/lib/i18n";
export function SharePost({id}:{id:string}){
  const language = useLanguage();
  const [message,setMessage]=useState("");
  async function share(){const url=new URL(`/discovery/posts/${id}`,window.location.origin).href;try{await navigator.clipboard.writeText(url);setMessage(tr(language,"Đã sao chép liên kết.","Link copied."));}catch{setMessage(url);}}
  return <div className="min-w-0"><button type="button" onClick={share} className={styles.action} aria-label={tr(language,"Sao chép liên kết bài viết","Copy post link")}><ShareIcon/>{tr(language,"Chia sẻ","Share")}</button>{message&&<p role="status" className="max-w-full break-all px-3 text-xs text-muted">{message}</p>}</div>;
}
