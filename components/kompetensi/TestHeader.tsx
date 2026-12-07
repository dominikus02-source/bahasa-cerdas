import { Clock, X, CheckCircle } from "lucide-react";

interface TestHeaderProps {
  title: string;
  type: string;
  currentSection: number;
  totalSections: number;
  currentQuestion: number;
  totalInSection: number;
  timeLeft: number;
  answeredCount: number;
  totalQuestions: number;
  onExit: () => void;
  fontScale?: "sm" | "md" | "lg";
  onFontScale?: (scale: "sm" | "md" | "lg") => void;
}

export default function TestHeader({
  title,
  type,
  currentSection,
  totalSections,
  currentQuestion,
  totalInSection,
  timeLeft,
  answeredCount,
  totalQuestions,
  onExit,
  fontScale = "md",
  onFontScale,
}: TestHeaderProps) {
  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const isLowTime = timeLeft <= 60 && timeLeft > 0;
  const isCritical = timeLeft <= 0;

  return (
    <header className="bg-bc-surface border-b border-bc-line sticky top-0 z-50">
      <div className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="shrink-0 min-h-11 flex items-center gap-1.5 px-2.5 py-1.5 rounded-bc-sm text-bc-text-2 hover:text-bc-text hover:bg-bc-surface-2 transition-colors text-sm font-medium"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
            <div className="h-6 w-px bg-bc-line shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-bc-text truncate leading-tight">
                {title}
              </h1>
              <div className="flex items-center gap-1.5 text-bc-small text-bc-text-2">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-bc-accent-soft text-bc-accent-strong rounded-bc-xs font-medium">
                  {type}
                </span>
                <span className="hidden xs:inline">
                  Bagian {currentSection + 1}/{totalSections}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onFontScale && (
              <div className="hidden sm:flex items-center rounded-full border border-bc-line p-0.5" role="group" aria-label="Ukuran huruf">
                {(["sm", "md", "lg"] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => onFontScale(size)}
                    aria-pressed={fontScale === size}
                    className={`min-h-9 px-2 text-bc-small font-semibold rounded-full ${
                      fontScale === size ? "bg-bc-accent text-bc-bg" : "text-bc-text-2"
                    }`}
                  >
                    {size === "sm" ? "A−" : size === "md" ? "A" : "A+"}
                  </button>
                ))}
              </div>
            )}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-bc-surface-2 rounded-bc-sm text-xs font-bold text-bc-text-2">
              <CheckCircle className="w-3.5 h-3.5 text-bc-accent-strong" />
              {answeredCount}/{totalQuestions}
            </div>

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-bc-sm font-mono font-bold text-xs sm:text-sm ${
                isCritical
                  ? "bg-bc-danger-soft text-bc-danger animate-pulse"
                  : isLowTime
                  ? "bg-bc-warning-soft text-bc-warning-strong border border-bc-line"
                  : "bg-bc-surface-2 text-bc-text"
              }`}
              role="timer"
              aria-live="polite"
              aria-label={`Sisa waktu ${formatTime(timeLeft)}`}
            >
              <Clock className={`w-3.5 h-3.5 ${isLowTime || isCritical ? "animate-pulse" : ""}`} />
              <span className="tabular-nums">{formatTime(timeLeft)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pb-2 sm:hidden">
          <div className="flex-1 h-1.5 bg-bc-surface-2 rounded-full overflow-hidden">
            <div
              className="h-full bg-bc-accent rounded-full transition-all duration-300"
              style={{
                width: `${totalQuestions > 0 ? (answeredCount / totalQuestions) * 100 : 0}%`,
              }}
            />
          </div>
          <span className="text-bc-small font-medium text-bc-text-2 tabular-nums">
            {currentQuestion + 1}/{totalInSection}
          </span>
        </div>
      </div>
    </header>
  );
}
