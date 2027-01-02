"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Delete,
  Lightbulb,
  Palette,
  Pencil,
  Puzzle,
  RotateCcw,
  Star,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";
import {
  lesson,
  type Level,
  type Mode,
  type Question,
} from "@/lib/game/bermain-latihan";
import s from "./bermain.module.css";

const modes = {
  susun: ["Susun Kata", "Susun huruf sesuai petunjuk.", Puzzle],
  rumpang: ["Kata Rumpang", "Cari huruf yang hilang.", Pencil],
  pasangan: ["Lengkapi Kalimat", "Pilih kata yang cocok.", BookOpen],
  makna: ["Makna Kata", "Cari persamaan atau lawan kata.", Lightbulb],
} as const;
const levels = { mudah: "TK", sedang: "SD 1–3", tantangan: "SD 4–6" };
const themes = ["langit", "taman", "laut"];
function save(key: string, value: string) {
  try {
    localStorage.setItem("bk_" + key, value);
  } catch {}
}
export default function BermainKataGame({ guestMode = false, backHref = "/arena/game", backLabel, lockedLevel, onlyModes, statusLabel, previewCharacterSrc }: {
  guestMode?: boolean; backHref?: string; backLabel?: string; lockedLevel?: Level; onlyModes?: Mode[]; statusLabel?: string; previewCharacterSrc?: string | null
} = {}) {
  const [mode, setMode] = useState<Mode>(onlyModes?.[0] ?? "susun");
  const [level, setLevel] = useState<Level>(lockedLevel ?? "mudah");
  const [theme, setTheme] = useState("langit");
  const [deck, setDeck] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [help, setHelp] = useState(false);
  const [done, setDone] = useState(false);
  const [missed, setMissed] = useState<Question[]>([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [stickers, setStickers] = useState<string[]>([]);
  const [earned, setEarned] = useState("");
  const [voice, setVoice] = useState(false);
  const [review, setReview] = useState(false);
  useEffect(() => {
    // Public learning mode has no account, storage or device speech service.
    if (guestMode) return;
    setVoice(
      "speechSynthesis" in window && "SpeechSynthesisUtterance" in window,
    );
    try {
      const saved = localStorage.getItem("bk_theme");
      if (saved && themes.includes(saved)) setTheme(saved);
      setBest(Number(localStorage.getItem("bk_best")) || 0);
      const album = JSON.parse(localStorage.getItem("bk_stickers") || "[]");
      if (Array.isArray(album))
        setStickers(album.filter((x) => typeof x === "string"));
    } catch {}
    return () => window.speechSynthesis?.cancel();
  }, [guestMode]);
  const q = deck[index],
    assemble = mode === "susun";
  const text = chosen.map((i) => q.options[i]).join("");
  const split = q?.key.indexOf("-");
  const answer =
    split >= 0 && text.length >= split
      ? text.slice(0, split) + "-" + text.slice(split)
      : text;
  function reset() {
    if (!guestMode) window.speechSynthesis?.cancel();
    setChosen([]);
    setWrong([]);
    setHelp(false);
    setDone(false);
  }
  function begin(m: Mode, again = false) {
    reset();
    setMode(m);
    setDeck(again ? missed : lesson(m, level));
    setIndex(0);
    setMissed([]);
    setReview(again);
    setScore(0);
    setEarned("");
  }
  function respond(value: string) {
    if (done) return;
    if (value !== q.answer) {
      setWrong([...wrong, value]);
      setHelp(true);
      setChosen([]);
      return;
    }
    if (help || wrong.length) setMissed([...missed, q]);
    setScore(score + (wrong.length ? 5 : help ? 8 : 10));
    setDone(true);
  }
  function next() {
    if (!guestMode && index + 1 === deck.length && !review) {
      const record = Math.max(score, best);
      setBest(record);
      save("best", String(record));
      const sticker = deck.find(
        (item) => !stickers.includes(item.key) && !missed.includes(item),
      )?.key;
      if (sticker && score >= 60) {
        const album = [...stickers, sticker];
        setEarned(sticker);
        setStickers(album);
        save("stickers", JSON.stringify(album));
      }
    }
    reset();
    setIndex(index + 1);
  }
  function speak() {
    if (guestMode) return;
    const part = new SpeechSynthesisUtterance(
      done ? q.why : q.prompt.replace("___", "titik titik"),
    );
    part.lang = "id-ID";
    part.rate = 0.86;
    part.onerror = (e) => {
      if (e.error !== "canceled" && e.error !== "interrupted") setVoice(false);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(part);
  }
  const back = () => {
    reset();
    setDeck([]);
    setIndex(0);
  };
  const hint =
    wrong.length >= 2
      ? "Jawabannya " + q.answer + ". Coba pilih sendiri."
      : q?.hint;
  return (
    <main className={s.page} data-theme-bk={theme}>
      <div className={s.wrap}>
        {guestMode && <p role="status" className="rounded-xl bg-bc-field p-3 text-sm text-bc-text-2">{statusLabel ?? "Gim solo tanpa akun aktif. Poin hanya berlaku selama permainan ini dan tidak disimpan ke profil, XP, atau nilai kelas."}</p>}
        <header className={s.row}>
          {deck.length ? (
            <Button variant="ghost" onClick={back}>
              <ArrowLeft size={17} />
              Menu
            </Button>
          ) : (
            <Link
              className={buttonClass({ variant: "ghost" })}
              href={backHref}
              prefetch={guestMode ? false : undefined}
            >
              <ArrowLeft size={17} />
              {backLabel ?? (guestMode ? "Ruang belajar" : "Arena")}
            </Link>
          )}
          {q ? (
            <strong>
              {index + 1} / {deck.length}
            </strong>
          ) : (
            <Button
              variant="secondary"
              aria-label={"Ganti tema, sekarang " + theme}
              onClick={() => {
                const t = themes[(themes.indexOf(theme) + 1) % 3];
                setTheme(t);
                if (!guestMode) save("theme", t);
              }}
            >
              <Palette size={19} />
              {theme}
            </Button>
          )}
        </header>
        {!deck.length ? (
          <>
            <section className={s.hero}>
              <div>
                <small>{previewCharacterSrc !== undefined ? "SAHABAT KATA" : "BERSAMA ZELBY"}</small>
                <h1>Bermain Kata</h1>
                <p>Delapan soal tanpa batas waktu.</p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {previewCharacterSrc===null ? null : <img alt="" src={previewCharacterSrc ?? "/junior/karakter/zelby_idle.webp"} />}
            </section>
            <div className={s.levels} role="group" aria-label="Pilih jenjang">
              {(lockedLevel ? [lockedLevel] : Object.keys(levels) as Level[]).map((l) => (
                <Button
                  key={l}
                  variant={level === l ? "murid" : "secondary"}
                  aria-pressed={level === l}
                  onClick={() => setLevel(l)}
                  disabled={lockedLevel !== undefined}
                >
                  {lockedLevel && backLabel === "Arena Junior" ? "Jenjang dipilih di Arena Junior" : levels[l]}
                </Button>
              ))}
            </div>
            <div className={s.menu}>
              {(onlyModes ?? Object.keys(modes) as Mode[]).map((m) => {
                const [title, desc, Icon] = modes[m];
                return (
                  <Button
                    key={m}
                    variant="secondary"
                    className={s.game}
                    onClick={() => begin(m)}
                  >
                    <span>
                      <Icon size={24} />
                    </span>
                    <span>
                      <b>{title}</b>
                      <small>{desc}</small>
                    </span>
                    <ChevronRight size={17} />
                  </Button>
                );
              })}
            </div>
            {!guestMode && <details className={s.album}>
              <summary>
                Stiker kata ({stickers.length}) · Rekor {best} poin
              </summary>
              {stickers.length ? (
                stickers.map((k) => (
                  <span key={k}>
                    <Star size={14} />
                    {k}
                  </span>
                ))
              ) : (
                <p>
                  Raih 60 poin dan jawab satu kata baru tanpa bantuan untuk
                  mendapat stiker.
                </p>
              )}
            </details>}
          </>
        ) : !q ? (
          <section className={s.card} aria-live="polite">
            <small>{review ? "LATIHAN ULANG" : "HASIL BERMAIN"}</small>
            <h1>
              {deck.length - missed.length} dari {deck.length} kata
            </h1>
            <p>
              berhasil kamu jawab tanpa bantuan. Skormu {score} dari{" "}
              {deck.length * 10} poin.
            </p>
            {earned && <strong>Stiker baru · {earned}</strong>}
            {missed.length > 0 && (
              <>
                <p>Ayo ulangi kata ini.</p>
                {missed.map((item) => (
                  <div className={s.note} key={item.key}>
                    {item.why}
                  </div>
                ))}
                <Button variant="murid" block onClick={() => begin(mode, true)}>
                  <RotateCcw size={17} />
                  Ulangi {missed.length} kata
                </Button>
              </>
            )}
            <Button
              variant={missed.length ? "secondary" : "murid"}
              block
              onClick={() => begin(mode)}
            >
              Main lagi
            </Button>
            <Button variant="ghost" block onClick={back}>
              Pilih permainan
            </Button>
          </section>
        ) : (
          <>
            <div className={s.track}>
              {deck.map((item, i) => (
                <span
                  key={item.key}
                  data-filled={i < index || (i === index && done)}
                />
              ))}
            </div>
            <section className={s.card}>
              <div className={s.row}>
                <b>{review ? "Latihan ulang" : modes[mode][0]}</b>
                <strong>{score} poin</strong>
              </div>
              <div className={s.prompt}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {previewCharacterSrc===null ? null : <img alt="" src={previewCharacterSrc ?? (done ? "/junior/karakter/zelby_celebrate.webp" : "/junior/karakter/zelby_thinking.webp")} />}
                <h2 aria-live="polite">{q.prompt}</h2>
                {!guestMode && voice && (
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label="Dengarkan"
                    onClick={speak}
                  >
                    <Volume2 size={18} />
                  </Button>
                )}
              </div>
              {!done && <p>{modes[mode][1]}</p>}
              {(assemble || q.pattern) && (
                <div className={s.answer}>
                  {done
                    ? q.key
                    : assemble
                      ? [...q.key]
                          .map((c, i) => (c === "-" ? "-" : answer[i] || "_"))
                          .join("")
                      : q.pattern}
                </div>
              )}
              {done ? (
                <div role="status" className={s.note}>
                  <b>{wrong.length ? "Sekarang tepat!" : "Tepat!"}</b>
                  <p>{q.why}</p>
                </div>
              ) : (
                <>
                  {help && (
                    <div role="status" className={s.note}>
                      {wrong.length > 0 && (
                        <b>{wrong[wrong.length - 1]} belum tepat. </b>
                      )}
                      {hint}
                    </div>
                  )}
                  <div className={assemble ? s.keys : s.options}>
                    {q.options.map((v, i) => (
                      <Button
                        key={i}
                        variant="secondary"
                        disabled={
                          assemble
                            ? chosen.includes(i) ||
                              chosen.length === q.options.length
                            : wrong.includes(v)
                        }
                        onClick={() =>
                          assemble ? setChosen([...chosen, i]) : respond(v)
                        }
                      >
                        {v}
                      </Button>
                    ))}
                  </div>
                  {assemble && (
                    <Button
                      variant="murid"
                      block
                      disabled={chosen.length !== q.options.length}
                      onClick={() => respond(answer)}
                    >
                      Periksa jawaban
                    </Button>
                  )}
                  <div className={s.row}>
                    <Button
                      variant="quiet"
                      disabled={help}
                      onClick={() => setHelp(true)}
                    >
                      <Lightbulb size={17} />
                      Petunjuk
                    </Button>
                    {assemble && (
                      <Button
                        variant="ghost"
                        disabled={!chosen.length}
                        onClick={() => setChosen(chosen.slice(0, -1))}
                      >
                        <Delete size={18} />
                        Hapus
                      </Button>
                    )}
                  </div>
                </>
              )}
              {done && (
                <Button variant="murid" block onClick={next}>
                  {index + 1 === deck.length
                    ? "Lihat hasil"
                    : "Soal berikutnya"}
                  <ChevronRight size={17} />
                </Button>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
