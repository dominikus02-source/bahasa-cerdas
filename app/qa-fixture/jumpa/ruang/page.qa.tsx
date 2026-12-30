/**
 * Fixture QA lokal bilah kontrol HP. Memakai kelas CSS ruang yang sama.
 */
import "@/components/jumpa/jumpa.css";
import { notFound } from "next/navigation";
import { Hand, Heart, Laugh, Mic, MonitorUp, PhoneOff, ThumbsUp, Video } from "lucide-react";
import JumpaLogo from "@/components/jumpa/JumpaLogo";
import { QaControls } from "../../QaControls";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production" || process.env.BC_QA_FIXTURE !== "1") notFound();
  const q = await searchParams;
  const theme = q.theme === "dark" ? "dark" : "light";
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.classList.toggle("dark", ${theme === "dark"});` }} />
      <style>{`nextjs-portal{display:none!important}`}</style>
      <QaControls theme={theme} app={false} />
      <div className="jumpa-scope">
        <div className="jumpa-room flex min-h-[100dvh] flex-col bg-[var(--clr-bg)] text-[var(--clr-text)]">
          <header className="jumpa-header jumpa-panggung-header">
            <div className="flex min-w-0 items-center gap-3">
              <JumpaLogo size={32} />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[var(--jp-accent)]">Berlangsung</p>
                <h1 className="text-[15px] font-bold">JUMPA Kelas 8B</h1>
              </div>
            </div>
          </header>
          <div className="mx-3 flex-1 rounded-bc-card border border-bc-line bg-bc-surface p-4">
            <p className="font-bold">Cerpen “Robohnya Surau Kami”</p>
            <p className="mt-2 text-sm text-bc-text-2">Layar Bu Rina</p>
          </div>
          <section className="jumpa-hand-queue" aria-label="Antrean angkat tangan">
            <div className="jumpa-hand-queue-head"><p>Antrean angkat tangan · 3</p><button type="button" className="jumpa-chip">Turunkan semua</button></div>
            <ol>
              <li><span className="jumpa-hand-rank">1</span><span className="min-w-0 flex-1">Salsa Aulia</span><span>0:42</span><button type="button" className="jumpa-chip">Beri giliran</button></li>
              <li><span className="jumpa-hand-rank">2</span><span className="min-w-0 flex-1">Dimas Pratama</span><span>0:25</span></li>
              <li><span className="jumpa-hand-rank">3</span><span className="min-w-0 flex-1">Alya Putri</span><span>0:08</span></li>
            </ol>
          </section>
          <div className="jumpa-react-tray" role="group" aria-label="Kirim reaksi">
            <button type="button" className="jumpa-react-btn" aria-label="Reaksi jempol"><ThumbsUp size={22} /></button>
            <button type="button" className="jumpa-react-btn" aria-label="Reaksi tepuk"><Laugh size={22} /></button>
            <button type="button" className="jumpa-react-btn" aria-label="Reaksi hati"><Heart size={22} /></button>
          </div>
          <div className="jumpa-dock-wrap jumpa-panggung-dock">
            <nav aria-label="Kontrol ruang" className="jumpa-dock">
              <div className="jumpa-ctl"><button type="button" className="jumpa-key" aria-label="Mik"><Mic size={22} /></button><span className="jumpa-ctl-label">Mik</span></div>
              <div className="jumpa-ctl"><button type="button" className="jumpa-key" aria-label="Kamera"><Video size={22} /></button><span className="jumpa-ctl-label">Kamera</span></div>
              <div className="jumpa-ctl"><button type="button" className="jumpa-key" aria-label="Layar"><MonitorUp size={22} /></button><span className="jumpa-ctl-label">Layar</span></div>
              <div className="jumpa-ctl"><button type="button" className="jumpa-key" data-on="true" data-tone="hand" aria-label="Tangan"><Hand size={22} /></button><span className="jumpa-ctl-label">Tangan</span></div>
              <div className="jumpa-ctl"><button type="button" className="jumpa-key" aria-label="Reaksi"><Laugh size={22} /></button><span className="jumpa-ctl-label">Reaksi</span></div>
              <div className="jumpa-ctl jumpa-ctl-leave"><button type="button" className="jumpa-key" data-variant="leave" aria-label="Keluar"><PhoneOff size={22} /></button><span className="jumpa-ctl-label">Keluar</span></div>
            </nav>
          </div>
        </div>
      </div>
    </>
  );
}
