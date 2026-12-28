"use client";

import Link from "next/link";
import { ArrowRight, Brain } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { learningGuidance } from "@/lib/learning-guidance";
import { useHomeData } from "./home-data";

export function MentorHomeCard() {
  const { myDay, myDayLoading } = useHomeData();
  const guidance = learningGuidance(myDay?.learnerState);
  return (
    <Card as="section" aria-label="NARA Mentor" variant="surface" className="flex h-full min-w-0 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-bc-icon bg-bc-violet-soft text-bc-violet">
          <Brain size={23} aria-hidden />
        </span>
        <h2 className="text-xl font-bold text-bc-text">NARA Mentor</h2>
      </div>
      <p className="text-sm leading-relaxed text-bc-text-2">
        {!myDayLoading && guidance.skill ? `${guidance.title}. ${guidance.explanation}`
          : "Kenali langkah belajar berikutnya dan coba latihan singkat dengan petunjuk."}
      </p>
      <div className="mt-auto">
        <Link href="/murid/mentor" className={buttonClass({ variant: "secondary", className: "w-full sm:w-fit" })}>
          Buka NARA Mentor <ArrowRight size={16} aria-hidden />
        </Link>
        <p className="mt-2 text-xs text-bc-text-2">Saran latihan tersedia tanpa kuota AI. Analisis mendalam untuk Premium.</p>
      </div>
    </Card>
  );
}
