"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { JalurCerdasIcon } from "@/components/shared/FeatureIcons";
import { SKILLS, type SkillId } from "@/lib/question-metadata/taxonomy";
import { learningGuidance } from "@/lib/learning-guidance";
import { focusTask, validFocus } from "@/lib/learning-focus";
import { useHomeData } from "./home-data";

export function JalurCerdasHomeCard() {
  const { myDay, me } = useHomeData();
  const guidance = learningGuidance(myDay?.learnerState);
  const suggested = guidance.skill ?? validFocus(myDay?.personalization?.targetSkill) ?? validFocus(myDay?.targetSkill);
  const storageKey = me?.id ? "bc:focus:" + me.id : null;
  return <FocusCard key={storageKey} storageKey={storageKey} suggested={suggested} evidenceReason={guidance.skill ? guidance.explanation : null} />;
}

function FocusCard({ storageKey, suggested, evidenceReason }: { storageKey: string | null; suggested: SkillId | null; evidenceReason: string | null }) {
  const [choice, setChoice] = useState<SkillId | null>(null);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    if (!storageKey) return;
    try { setChoice(validFocus(localStorage.getItem(storageKey))); }
    catch { setTemporary(true); }
  }, [storageKey]);
  const skill = choice ?? suggested ?? "READING";
  const task = focusTask(skill);
  return (
    <Card as="section" aria-label="Jalur Cerdas" variant="surface" accent className="h-full min-w-0">
      <div className="flex items-center gap-3">
        <JalurCerdasIcon size={44} />
        <h2 className="text-xl font-extrabold text-bc-text">Jalur Cerdas</h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-bc-text-2">
        Pilih satu unit di peta. Setelah berlatih, coba terapkan hasilnya pada bacaan baru.
      </p>
      <Link href="/arena/jalur-cerdas" className={buttonClass({ variant: "secondary", className: "mt-3 w-full sm:w-auto" })}>
        Buka Jalur Cerdas
      </Link>
      <div className="mt-5 border-t border-bc-border pt-4">
        <label className="block text-sm font-semibold text-bc-text">
          Fokus latihan mandiri
          <select className="mt-2 block min-h-11 w-full rounded-bc-sm border border-bc-border bg-bc-surface px-3 text-base text-bc-text"
            value={choice ?? ""} onChange={event => {
              const next = validFocus(event.target.value);
              setChoice(next);
              if (!storageKey) return;
              try {
                if (next) localStorage.setItem(storageKey, next);
                else localStorage.removeItem(storageKey);
                setTemporary(false);
              } catch { setTemporary(true); }
            }}>
            <option value="">{suggested ? "Saran untukmu" : "Mulai di sini"} · {SKILLS[suggested ?? "READING"]}</option>
            {Object.entries(SKILLS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div aria-live="polite" className="mt-3 space-y-2 text-sm leading-relaxed text-bc-text-2">
          {choice && <p className="text-xs">{temporary || !storageKey ? "Pilihan berlaku selama halaman ini terbuka." : "Pilihanmu tersimpan di perangkat ini."}</p>}
          {!choice && evidenceReason && <p>{evidenceReason}</p>}
          <p>{task.read}</p>
          <p>{task.write}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link prefetch={false} href="/artikel" className={buttonClass({ variant: "soft" })}>Baca di AKSARA</Link>
          <Link prefetch={false} href={`/arena/ai?fokus=${skill}`} className={buttonClass({ variant: "ghost" })}>Tanya NARA</Link>
          <Link prefetch={false} href={`/murid/karya/tulis?type=${task.type}&fokus=${skill}`} className={buttonClass({ variant: "ghost" })}>Tulis di KARYA</Link>
        </div>
      </div>
    </Card>
  );
}
