import type { VideoBuku } from "@/lib/buku/video-menengah";
import { Card } from "@/components/ui/card";
import { BukuPanelHeader } from "./buku-ui";

export function VideoPendamping({video}:{video:VideoBuku}){
  return <Card as="section" variant="surface" aria-labelledby="judul-visual" className="bb-panel">
    <BukuPanelHeader kategori="video" id="judul-visual" title="Video pendamping visual" detail={video.keterbatasan}/>
    <p className="text-sm text-bc-text-2">Teks pada layar, tanpa narasi. Tekan Putar saat siap.</p>
    <div className="bb-media-player"><video controls playsInline preload="none" aria-label={video.judul} src={`/api/buku/media/${encodeURIComponent(video.kode)}`} /></div>
    <details className="bb-disclosure">
      <summary>Baca isi video (hemat kuota)</summary>
      <ol>{video.scenes.map((scene,i)=><li key={i} className="bb-scene"><span className="bb-mini-label">Bagian {i+1}</span><h3 className="font-semibold">{scene.judul}</h3><p>{scene.teks}</p><p className="text-sm text-bc-text-2">{scene.diagram}</p></li>)}</ol>
    </details>
  </Card>;
}

