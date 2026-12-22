"use client";

import { useState, useEffect, useRef } from "react";
import { Plus, Edit2, Trash2, Eye, EyeOff, FileText, Feather, Image as ImageIcon, X, Bold, Italic, List, Link as LinkIcon, Heading } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { hitungKata } from "@/lib/artikel/hitung-kata";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { preserveLeadingIndentation } from "@/lib/artikel/preserve-indentation";
import SafeMediaImage from "@/components/shared/safe-media-image";

export default function GuruArtikelPage() {
  const [artikel, setArtikel] = useState<Array<{ id: string; title: string; isPublished: boolean; articleType: string | null; readCount: number; createdAt: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState("");
  const [listError, setListError] = useState(false);
  const [filter, setFilter] = useState("Semua");
  const originalExcerpt = useRef<string | undefined>(undefined);
  const visible = artikel.filter(item => filter === "Semua" || (filter === "Terbit") === item.isPublished);

  const [form, setForm] = useState({
    title: "",
    content: "",
    tags: "",
    isPublished: false,
    coverImage: "",
    articleType: "ARTIKEL",
  });

  useEffect(() => { fetchArtikel(); }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("type")?.toLowerCase() === "puisi") {
      setForm((f) => ({ ...f, articleType: "PUISI" }));
    }
  }, []);

  async function fetchArtikel() {
    setListError(false);
    setLoading(true);
    try {
      const res = await fetch("/api/guru/artikel", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setArtikel(data.data || []);
    } catch {
      setListError(true);
    } finally {
      setLoading(false);
    }
  }

  async function uploadImage(file: File) {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.set("file", file);
      const res = await fetch("/api/upload/image", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok) setForm(current => ({ ...current, coverImage: data.url }));
      else alert(data.error || "Gagal upload");
    } catch { alert("Gagal upload gambar"); }
    setUploading(false);
  }

  function insertMarkdown(before: string, after = "") {
    const ta = document.querySelector("#artikel-content") as HTMLTextAreaElement;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const text = form.content;
    const selected = text.substring(start, end);
    const newText = text.substring(0, start) + before + selected + after + text.substring(end);
    setForm({ ...form, content: newText });
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || uploading) return;
    if (!form.title.trim() || !form.content.trim()) {
      setNotice("Lengkapi judul dan isi tulisan.");
      setShowPreview(false);
      return;
    }
    setSaving(true);
    setNotice("");
    try {
      const res = await fetch("/api/guru/artikel", {
        method: editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form, id: editId ?? undefined, excerpt: originalExcerpt.current,
          tags: form.tags.split(",").map(t => t.trim()).filter(Boolean),
        }),
      });
      if (!res.ok) throw new Error();
      resetForm();
      setFilter("Semua");
      setNotice(form.isPublished ? "Tulisan sudah terbit." : "Draf tersimpan.");
      void fetchArtikel();
    } catch {
      setNotice("Penyimpanan belum terkonfirmasi. Periksa koneksi dan daftar tulisan sebelum mencoba lagi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus tulisan ini?")) return;
    try {
      const res = await fetch(`/api/guru/artikel?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setNotice("Tulisan dihapus.");
      void fetchArtikel();
    } catch {
      setNotice("Tulisan gagal dihapus.");
    }
  }

  async function handleEdit(id: string) {
    setOpening(true);
    setNotice("");
    try {
      const res = await fetch(`/api/guru/artikel?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const { artikel: a } = await res.json();
      if (a?.id !== id || typeof a.content !== "string" || !Array.isArray(a.tags)) throw new Error();
      originalExcerpt.current = a.excerpt && a.excerpt !== a.content.slice(0, 200) ? a.excerpt : undefined;
      setForm({
        title: a.title, content: a.content, tags: a.tags.join(", "),
        isPublished: a.isPublished, coverImage: a.coverImage || "",
        articleType: a.articleType === "PUISI" ? "PUISI" : "ARTIKEL",
      });
      setEditId(id);
      setShowForm(true);
      setShowPreview(false);
      requestAnimationFrame(() => document.getElementById("aksara-title")?.focus());
    } catch {
      setNotice("Naskah belum bisa dibuka. Coba lagi.");
    } finally {
      setOpening(false);
    }
  }

  function resetForm() {
    setNotice("");
    originalExcerpt.current = undefined;
    setShowPreview(false);
    setShowForm(false);
    setEditId(null);
    setForm({ title: "", content: "", tags: "", isPublished: false, coverImage: "", articleType: "ARTIKEL" });
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-bc-text">AKSARA</h1>
          <p className="text-sm text-bc-text-2 mt-1">Kelola draf dan tulisan yang sudah terbit.</p>
        </div>
        {!showForm && <Button variant="accent" disabled={opening} onClick={() => { setNotice(""); setShowForm(true); }}>
          <Plus size={16} /> Tulis karya
        </Button>}
      </div>

      {!showForm && <p role="status" className="mb-3 text-sm text-bc-text-2">{opening ? "Membuka naskah…" : notice}</p>}
      {showForm && (
        <Card variant="surface" className="p-4 sm:p-6 mb-6">
          <form onSubmit={handleSubmit}>
            <fieldset disabled={saving} className="min-w-0 space-y-5">
            <div className="flex items-center gap-1.5 bg-bc-surface-2 border border-bc-line rounded-xl p-1.5 w-fit max-w-full flex-wrap">
              <button
                type="button"
                onClick={() => setForm({ ...form, articleType: "ARTIKEL" })}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${form.articleType === "ARTIKEL" ? "bg-bc-aud-grad text-white shadow" : "text-bc-text-2 hover:bg-bc-surface"}`}
              >
                <FileText size={15} /> Artikel
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, articleType: "PUISI" })}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${form.articleType === "PUISI" ? "bg-bc-aud-grad text-white shadow" : "text-bc-text-2 hover:bg-bc-surface"}`}
              >
                <Feather size={15} /> Puisi
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-bc-text mb-1.5" htmlFor="aksara-title">Judul</label>
                  <input
                    id="aksara-title" value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full rounded-xl border-2 border-bc-line px-4 py-3 text-sm focus:border-bc-aud focus:outline-none transition-colors"
                    placeholder="Judul tulisan"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-bc-text mb-1.5">Tag</label>
                  <input
                    aria-label="Tag" value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    className="w-full rounded-xl border-2 border-bc-line px-4 py-3 text-sm focus:border-bc-aud focus:outline-none transition-colors"
                    placeholder="Rencana Pembelajaran, Kurikulum Nasional, Tips Mengajar"
                  />
                  <p className="text-xs text-bc-text-2 mt-1">Pisahkan dengan koma</p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-bc-text mb-1.5">Gambar sampul</label>
                  <input
                    type="file"
                    ref={fileRef}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-bc-line text-sm text-bc-text-2 hover:border-bc-aud hover:text-emerald-600 transition-colors">
                      <ImageIcon size={18} /> {uploading ? "Mengunggah..." : "Unggah sampul"}
                    </button>
                    <input
                      aria-label="Tautan sampul" disabled={uploading} value={form.coverImage}
                      onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                      className="min-w-0 basis-44 flex-1 rounded-xl border-2 border-bc-line px-4 py-2.5 text-sm focus:border-bc-aud focus:outline-none transition-colors"
                      placeholder="Atau masukkan URL gambar"
                    />
                  </div>
                  {form.coverImage && (
                    <div className="relative mt-3 rounded-xl overflow-hidden border border-bc-line">
                      <SafeMediaImage
                        src={form.coverImage}
                        alt={form.title || "Cover artikel"}
                        fallbackType="article"
                        containerClassName="w-full h-48"
                      />
                      <button type="button" aria-label="Hapus sampul" disabled={uploading} onClick={() => setForm({ ...form, coverImage: "" })}
                        className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 shadow">
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>


            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-bc-text" htmlFor="artikel-content">Isi tulisan</label>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setShowPreview(!showPreview)}
                    className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${showPreview ? "bg-bc-surface-2 text-bc-text" : "bg-bc-surface-2 text-bc-text-2"}`}>
                    {showPreview ? "Ubah" : "Pratinjau"}
                  </button>
                </div>
              </div>

              {!showPreview ? (
                <div className="border-2 border-bc-line rounded-xl overflow-hidden focus-within:border-bc-aud transition-colors">
                  <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-bc-surface-2 border-b border-bc-line">
                    {[
                      { icon: <Heading size={14} />, before: "## ", after: "", title: "Subjudul" },
                      { icon: <Bold size={14} />, before: "**", after: "**", title: "Tebal" },
                      { icon: <Italic size={14} />, before: "_", after: "_", title: "Miring" },
                      { icon: <List size={14} />, before: "- ", after: "", title: "Daftar" },
                      { icon: <LinkIcon size={14} />, before: "[", after: "](url)", title: "Tautan" },
                    ].map((btn) => (
                      <button key={btn.title} type="button" onClick={() => insertMarkdown(btn.before, btn.after)}
                        className="p-1.5 rounded-lg hover:bg-gray-200 text-bc-text-2 hover:text-bc-text transition-colors" title={btn.title}>
                        {btn.icon}
                      </button>
                    ))}
                    
                  </div>
                  <textarea
                    id="artikel-content"
                    value={form.content}
                    onChange={(e) => setForm({ ...form, content: e.target.value })}
                    className="w-full px-4 py-3 text-base leading-relaxed min-h-[320px] bg-bc-surface text-bc-text focus:outline-none resize-y"
                    placeholder="Tulis di sini…&#10;&#10;## Sub Judul&#10;&#10;Paragraf pertama..."
                    required
                  />
                </div>
              ) : (
                <div className="artikel-content border border-bc-line rounded-xl p-4 min-h-[240px] bg-bc-surface">
                  {form.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{preserveLeadingIndentation(form.content)}</ReactMarkdown>
                  ) : (
                    <p className="text-bc-text-2 italic">Belum ada konten</p>
                  )}
                </div>
              )}
            </div>

            <p className="text-sm text-bc-text-2">{hitungKata(form.content)} kata</p>
            <label className="flex items-start gap-3 rounded-xl bg-bc-surface-2 p-4 text-sm text-bc-text">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={form.isPublished}
                onChange={e => setForm({ ...form, isPublished: e.target.checked })} />
              <span><strong>Tampilkan di AKSARA</strong>
                <span className="block mt-1 text-bc-text-2">{form.isPublished
                  ? "Siapa pun bisa membaca tulisan ini setelah disimpan."
                  : "Setelah disimpan sebagai draf, tulisan tidak tampil di halaman publik."}</span>
              </span>
            </label>
            {notice && <p role="alert" className="text-sm text-bc-danger">{notice}</p>}
            <div className="flex flex-wrap gap-3">
              <Button variant="accent" type="submit" loading={saving} disabled={uploading}>
                {form.isPublished ? (editId ? "Simpan dan terbitkan" : "Terbitkan") : "Simpan draf"}
              </Button>
              <Button type="button" variant="secondary" disabled={uploading} onClick={() => {
                if (confirm("Tutup tanpa menyimpan perubahan?")) resetForm();
              }}>Batal</Button>
            </div>
            </fieldset>
          </form>
        </Card>
      )}

      {!showForm && <>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Status tulisan">
        {["Semua", "Draf", "Terbit"].map(status => (
          <Button type="button" key={status} size="sm" variant={status === filter ? "soft" : "secondary"}
            aria-pressed={status === filter} onClick={() => setFilter(status)}>{status}</Button>
        ))}
      </div>
      {listError ? <Button variant="secondary" onClick={fetchArtikel}>Muat ulang daftar tulisan</Button> : loading ? <div className="text-center py-12 text-bc-text-2">Memuat...</div> : (
        artikel.length === 0 ? (
          <div className="text-center py-16">
            <Feather size={48} className="mx-auto text-gray-200 mb-3" />
            <p className="text-bc-text-2 font-medium">Belum ada karya</p>
            <p className="text-sm text-bc-text-2 mt-1">Tulis artikel atau puisi pertamamu untuk dibaca publik</p>
          </div>
        ) : (
          <div className="space-y-3">
            {!visible.length && <p role="status">Tidak ada tulisan dengan status ini.</p>}
            {visible.map((a) => (
              <Card key={a.id} className="p-4 flex flex-wrap gap-2 items-center justify-between hover:shadow-md transition-shadow">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold min-w-0 [overflow-wrap:anywhere]">{a.title}</p>
                    {a.articleType === "PUISI" ? (
                      <Badge variant="secondary" className="text-[10px] flex items-center gap-1 bg-bc-surface-2 text-bc-text"><Feather size={10} /> Puisi</Badge>
                    ) : null}
                    {a.isPublished ? (
                      <Badge variant="success" className="text-[10px] flex items-center gap-1"><Eye size={10} /> Terbit</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] flex items-center gap-1"><EyeOff size={10} /> Draf</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-xs text-bc-text-2">{a.readCount} dibaca</span>
                    <span className="text-xs text-bc-text-2">{new Date(a.createdAt).toLocaleDateString("id")}</span>
                  </div>
                </div>
                <div className="flex gap-1 ml-4">
                  <button disabled={opening} onClick={() => handleEdit(a.id)} aria-label={`Ubah ${a.title}`} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"><Edit2 size={16} /></button>
                  <button disabled={opening} onClick={() => handleDelete(a.id)} aria-label={`Hapus ${a.title}`} className="p-2 rounded-lg hover:bg-red-50 text-red-600 transition-colors"><Trash2 size={16} /></button>
                </div>
              </Card>
            ))}
          </div>
        )
      )}
      </>}
    </div>
  );
}
