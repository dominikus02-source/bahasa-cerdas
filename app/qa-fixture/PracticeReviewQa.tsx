"use client";
import { useState } from "react";
import { SubmissionReview } from "@/components/kelas/SubmissionReview";
// Dev fixture only; callbacks remain local, no real accounts, class or storage.
export function PracticeReviewQa(){
  const [scope,setScope]=useState("a");
  return <main className="mx-auto max-w-3xl p-3">
    <button type="button" onClick={()=>setScope(s=>s==="a"?"b":"a")}>Ganti kelas QA</button>
    <SubmissionReview penugasanId={"task-"+scope} groupId={"class-"+scope} onClose={()=>{}} onGraded={()=>{}} />
  </main>;
}
