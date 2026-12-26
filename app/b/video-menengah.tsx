import type { VideoBuku } from "@/lib/buku/video-menengah";
export function VideoPendamping({video}:{video:VideoBuku}){
  return <section aria-labelledby="judul-visual" className="space-y-3 rounded-xl border border-bc-line p-4">
    <h2 id="judul-visual" className="text-bc-h2 font-bold">Video pendamping visual</h2>
    <p className="text-sm text-bc-text-2">{video.keterbatasan} Teks pada layar, tanpa narasi. Tekan Putar saat siap.</p>
    <video controls playsInline preload="none" className="aspect-video w-full rounded-lg bg-bc-surface-2" aria-label={video.judul} src={`/api/buku/media/${encodeURIComponent(video.kode)}`} />
    <details className="rounded-xl border border-bc-line p-3">
      <summary className="min-h-11 cursor-pointer font-semibold">Baca isi video (hemat kuota)</summary>
      <ol className="space-y-3">{video.scenes.map((scene,i)=><li key={i}><h3 className="font-semibold">{scene.judul}</h3><p>{scene.teks}</p><p className="text-sm text-bc-text-2">{scene.diagram}</p></li>)}</ol>
    </details>
  </section>;
}
