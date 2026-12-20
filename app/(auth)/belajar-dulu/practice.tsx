"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const QUESTIONS = [
  {
    prompt: "Kalimat mana yang diawali huruf kapital dengan tepat?",
    choices: ["setiap pagi, Lia membaca buku.", "Setiap pagi, Lia membaca buku.", "Setiap pagi, lia membaca buku."],
    answer: 1,
    reason: "Huruf kapital dipakai pada awal kalimat dan nama orang.",
  },
  {
    prompt: "Kata apa yang maknanya paling dekat dengan «cermat»?",
    choices: ["Teliti", "Terburu-buru", "Ramai"],
    answer: 0,
    reason: "Cermat berarti teliti atau berhati-hati saat melakukan sesuatu.",
  },
  {
    prompt: "Kalimat mana yang merupakan ajakan?",
    choices: ["Perpustakaan buka pukul delapan.", "Rani meminjam dua buku.", "Ayo, kita membaca bersama!"],
    answer: 2,
    reason: "Kata «ayo» digunakan untuk mengajak orang lain melakukan sesuatu.",
  },
] as const;

export default function GuestPractice() {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = QUESTIONS[index];

  const moveTo = (next: number, retry = false) => {
    setIndex(next);
    setChoice(null);
    if (retry) setCorrect(0);
    heading.current?.focus();
  };

  return (
    <Card variant="surface" pad className="space-y-4">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-bold text-bc-text">
        {question ? `Latihan ${index + 1} dari ${QUESTIONS.length}` : "Latihan selesai"}
      </h2>
      {question ? (
        <>
          <p className="text-bc-text">{question.prompt}</p>
          <div className="grid gap-2" role="group" aria-label="Pilihan jawaban">
            {question.choices.map((item, i) => (
              <Button
                key={item}
                type="button"
                variant={choice === i ? "soft" : "secondary"}
                size="md"
                block
                aria-pressed={choice === i}
                disabled={choice !== null}
                className="h-auto min-h-11 justify-start whitespace-normal py-2 text-left"
                onClick={() => {
                  if (choice !== null) return;
                  setChoice(i);
                  setCorrect((count) => count + Number(i === question.answer));
                }}
              >
                {item}
              </Button>
            ))}
          </div>
          {choice !== null && (
            <>
              <Alert tone={choice === question.answer ? "success" : "info"} title={choice === question.answer ? "Benar!" : "Belum tepat"}>
                {question.reason}
              </Alert>
              <Button type="button" variant="primary" onClick={() => moveTo(index + 1)}>
                {index + 1 < QUESTIONS.length ? "Soal berikutnya" : "Lihat hasil latihan"}
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <p role="status" className="text-bc-text">Kamu menjawab benar {correct} dari {QUESTIONS.length} soal.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/register?utm_source=belajar_dulu&utm_medium=hasil&utm_campaign=latihan_gratis" prefetch={false} className={buttonClass({ variant: "primary" })}>
              Daftar gratis
            </Link>
            <Link href="/login" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              Masuk
            </Link>
            <Button type="button" variant="secondary" onClick={() => moveTo(0, true)}>Coba lagi</Button>
            <Link href="/" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              Kembali ke beranda
            </Link>
          </div>
        </>
      )}
    </Card>
  );
}
