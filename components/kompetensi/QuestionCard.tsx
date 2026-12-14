import { Flag } from "lucide-react";
import ListeningAudioPlayer from "./ListeningAudioPlayer";

interface Option {
  id: string;
  text: string;
}

interface QuestionCardProps {
  questionNumber: number;
  totalInSection: number;
  sectionName: string;
  question: {
    id: string;
    text: string;
    type?: string;
    passage?: string;
    audioUrl?: string;
    imageUrl?: string;
    options: Option[];
  };
  selectedAnswer: string | null;
  isFlagged: boolean;
  onSelectAnswer: (questionId: string, optionId: string) => void;
  onToggleFlag: () => void;
  isListening?: boolean;
  locked?: boolean;
  fontScale?: "sm" | "md" | "lg";
}

function isMulti(type?: string): boolean {
  return String(type || "").toUpperCase().includes("MCMA");
}

function isKategori(type?: string): boolean {
  return String(type || "").toUpperCase().includes("KATEGORI");
}

function selectedSet(value: string | null): Set<string> {
  if (!value) return new Set();
  return new Set(value.split(/[,|]/).map((part) => part.trim()).filter(Boolean));
}

const FONT = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
} as const;

export default function QuestionCard({
  questionNumber,
  totalInSection,
  sectionName,
  question,
  selectedAnswer,
  isFlagged,
  onSelectAnswer,
  onToggleFlag,
  isListening,
  locked,
  fontScale = "md",
}: QuestionCardProps) {
  const hasPassage = !!question.passage;
  const multi = isMulti(question.type);
  const kategori = isKategori(question.type);
  const chosen = selectedSet(selectedAnswer);
  const promptClass = FONT[fontScale];

  const commit = (next: string) => {
    if (locked) return;
    onSelectAnswer(question.id, next);
  };

  return (
    <div className={hasPassage ? "lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start" : ""}>
      {hasPassage && (
        <div className="mb-4 lg:mb-0 lg:sticky lg:top-4 bg-bc-surface-2 rounded-bc-card border border-bc-line p-3.5 sm:p-4">
          <div className="text-bc-eyebrow font-bold text-bc-text-3 mb-1.5">
            Bacaan
          </div>
          <div className={`max-w-none text-bc-text-2 leading-relaxed overflow-y-auto pr-1 max-h-[38vh] lg:max-h-[calc(100vh-9rem)] ${promptClass}`}>
            {question.passage}
          </div>
        </div>
      )}

      <div className="space-y-4 sm:space-y-5">
      <div className="bg-bc-surface rounded-bc-card border border-bc-line shadow-bc-1">
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-bc-small font-bold text-bc-accent-strong bg-bc-accent-soft px-2 sm:px-2.5 py-1 rounded-full border border-bc-line">
                {sectionName}
              </span>
              <span className="text-bc-small text-bc-text-3 font-medium">
                Soal {questionNumber} dari {totalInSection}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleFlag}
              disabled={locked}
              className={`shrink-0 min-h-11 min-w-11 inline-flex items-center justify-center rounded-bc-sm transition-colors ${
                isFlagged
                  ? "bg-bc-warning-soft text-bc-warning-strong border border-bc-line"
                  : "text-bc-text-3 hover:text-bc-text hover:bg-bc-surface-2"
              }`}
              title={isFlagged ? "Hapus tanda" : "Tandai ragu-ragu"}
              aria-pressed={isFlagged}
              aria-label={isFlagged ? "Hapus tanda ragu-ragu" : "Tandai ragu-ragu"}
            >
              <Flag className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {isListening && question.audioUrl && (
            <div className="mb-4">
              <p className="mb-2 rounded-bc-sm border border-bc-line bg-bc-accent-soft px-3 py-2 text-bc-small font-semibold text-bc-accent-strong">
                Simak audio berikut. Dengarkan dengan saksama sebelum menjawab. Audio diputar satu kali.
              </p>
              <ListeningAudioPlayer
                src={question.audioUrl.includes("supabase.co") ? `/api/kompetensi/audio/${question.id}` : question.audioUrl}
                maxPlays={1}
                storageKey={question.id}
              />
            </div>
          )}

          {question.imageUrl && (
            <div className="mb-4 rounded-bc-tile overflow-hidden border border-bc-line">
              <img
                src={question.imageUrl}
                alt="Gambar soal"
                className="w-full max-h-48 sm:max-h-64 object-contain mx-auto"
              />
            </div>
          )}

          <p className={`${promptClass} text-bc-text leading-relaxed font-medium`}>
            {question.text}
          </p>
          {multi && (
            <p className="mt-2 text-bc-small text-bc-text-2">Pilih semua jawaban yang benar.</p>
          )}
          {kategori && (
            <p className="mt-2 text-bc-small text-bc-text-2">Nilai setiap pernyataan: Benar atau Salah.</p>
          )}
        </div>
      </div>

      {kategori ? (
        <div className="grid gap-2.5" role="group" aria-label="Pernyataan">
          {question.options?.map((option, index) => {
            const benarKey = `${index}:benar`;
            const salahKey = `${index}:salah`;
            const mark = chosen.has(benarKey) ? "benar" : chosen.has(salahKey) ? "salah" : "";
            const setMark = (value: "benar" | "salah") => {
              const next = new Set(chosen);
              next.delete(benarKey);
              next.delete(salahKey);
              next.add(value === "benar" ? benarKey : salahKey);
              commit([...next].sort().join(","));
            };
            return (
              <div key={`${index}-${option.id || option.text}`} className="rounded-bc-tile border border-bc-line bg-bc-surface p-3.5">
                <p className={`${promptClass} text-bc-text mb-2`}>{option.text}</p>
                <div className="flex gap-2">
                  {(["benar", "salah"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={locked}
                      onClick={() => setMark(value)}
                      aria-pressed={mark === value}
                      className={`min-h-11 flex-1 rounded-full text-sm font-semibold border ${
                        mark === value
                          ? "bg-bc-accent-soft text-bc-accent-strong border-bc-accent"
                          : "bg-bc-surface-2 text-bc-text-2 border-bc-line"
                      }`}
                    >
                      {value === "benar" ? "Benar" : "Salah"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      <div className="grid gap-2.5 sm:gap-3" role={multi ? "group" : "radiogroup"} aria-label="Pilihan jawaban">
        {question.options?.map((option) => {
          const optId = option.id || option.text;
          const optText = typeof option === "string" ? option : option.text;
          const isSelected = multi ? chosen.has(optId) : selectedAnswer === optId;
          const toggle = () => {
            if (!multi) {
              commit(optId);
              return;
            }
            const next = new Set(chosen);
            if (next.has(optId)) next.delete(optId);
            else next.add(optId);
            commit([...next].sort().join(","));
          };

          const className = `w-full text-left rounded-bc-tile p-3.5 sm:p-5 min-h-11 transition-colors border-2 ${
            isSelected
              ? "bg-bc-accent-soft border-bc-accent"
              : "bg-bc-surface border-bc-line hover:border-bc-accent hover:bg-bc-surface-2"
          }`;
          const label = (
            <span className={`${promptClass} leading-snug block ${isSelected ? "text-bc-accent-strong font-medium" : "text-bc-text"}`}>
              {optText}
            </span>
          );
          if (multi) {
            return (
              <button key={optId} type="button" onClick={toggle} disabled={locked} role="checkbox" aria-checked={isSelected} aria-label={`Pilihan jawaban: ${optText}`} className={className}>
                {label}
              </button>
            );
          }
          return (
            <button key={optId} type="button" onClick={toggle} disabled={locked} role="radio" aria-checked={isSelected} aria-label={`Pilihan jawaban: ${optText}`} className={className}>
              {label}
            </button>
          );
        })}
      </div>
      )}
      </div>
    </div>
  );
}
