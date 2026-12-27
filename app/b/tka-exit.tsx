"use client";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, type ReactNode, type MutableRefObject } from "react";

const TkaExitContext = createContext<MutableRefObject<number|null>|null>(null);

// Scope the in-memory deadline to this QR detail page; never store answers.
export function TkaExitBoundary({children}:{children:ReactNode}) {
  const deadline = useRef<number|null>(null);
  return <TkaExitContext.Provider value={deadline}>{children}</TkaExitContext.Provider>;
}

export function useTkaExitGuard(activeDeadline:number|null) {
  const deadline=useContext(TkaExitContext);
  useEffect(()=>{
    if(!deadline||activeDeadline===null)return;
    deadline.current=activeDeadline;
    return ()=>{if(deadline.current===activeDeadline)deadline.current=null};
  },[deadline,activeDeadline]);
}

export function TkaIndexLink({href,className,children,prefetch=false}:{href:string;className?:string;children:ReactNode;prefetch?:false}) {
  const deadline=useContext(TkaExitContext);
  return <Link href={href} prefetch={prefetch} className={className} onNavigate={event=>{
    // onNavigate is same-tab client navigation only, not a modified click
    // that opens another tab and leaves the original attempt intact.
    const activeUntil=deadline?.current;
    if(activeUntil!=null&&Date.now()<activeUntil&&!window.confirm("Kembali ke indeks? Jawaban latihan yang sedang berjalan akan terhapus."))event.preventDefault();
  }}>{children}</Link>;
}
