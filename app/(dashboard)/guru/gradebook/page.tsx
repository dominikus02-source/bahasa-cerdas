"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { QuizScores } from "./quiz-scores"
import { BookOpen, Download, FileSpreadsheet, Search, Users, BarChart3, FileText, ChevronDown } from "lucide-react"

type Group = { id: string; name: string; grade: string }

const SUMBER_COLOR: Record<string, string> = {
  MANUAL: "bg-slate-100 text-slate-500",
  PENUGASAN: "bg-blue-50 text-blue-600",
  KARYA: "bg-purple-50 text-purple-600",
  QUIZ: "bg-amber-50 text-amber-600",
  GAME: "bg-green-50 text-green-600",
  JALUR_CERDAS: "bg-teal-50 text-teal-600",
  UKBI_TKA: "bg-indigo-50 text-indigo-600",
  MATERI_LATIHAN: "bg-orange-50 text-orange-600",
}

const getColor = (skor: number | null | undefined) => {
  if (skor === null || skor === undefined) return "text-gray-300"
  if (skor >= 85) return "text-emerald-600"
  if (skor >= 70) return "text-green-600"
  if (skor >= 60) return "text-amber-600"
  if (skor >= 40) return "text-orange-600"
  return "text-red-600"
}

export default function GradebookPage() {
  const [groups, setGroups] = useState<Group[]>([])
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [view, setView] = useState<"kategori" | "penugasan" | "kuis">("kuis")
  const [failure, setFailure] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const groupRequest = useRef<AbortController | null>(null)

` ` `c`o`n`s`t` `l`o`a`d`G`r`o`u`p` `=` `u`s`e`C`a`l`l`b`a`c`k`(`a`s`y`n`c` `(`i`d`:` `s`t`r`i`n`g`)` `=`>` `{`
` ` ` ` `g`r`o`u`p`R`e`q`u`e`s`t`.`c`u`r`r`e`n`t`?`.`a`b`o`r`t`(`)`
` ` ` ` `c`o`n`s`t` `r`e`q`u`e`s`t` `=` `n`e`w` `A`b`o`r`t`C`o`n`t`r`o`l`l`e`r`(`)`
` ` ` ` `g`r`o`u`p`R`e`q`u`e`s`t`.`c`u`r`r`e`n`t` `=` `r`e`q`u`e`s`t`
` ` ` ` `s`e`t`S`e`l`e`c`t`e`d`G`r`o`u`p`(`i`d`)`
` ` ` ` `s`e`t`D`a`t`a`(`n`u`l`l`)`
` ` ` ` `s`e`t`F`a`i`l`u`r`e`(`n`u`l`l`)`
` ` ` ` `s`e`t`L`o`a`d`i`n`g`(`t`r`u`e`)`
` ` ` ` `t`r`y` `{`
` ` ` ` ` ` `c`o`n`s`t` `r`e`s` `=` `a`w`a`i`t` `f`e`t`c`h`(`"`/`a`p`i`/`g`u`r`u`/`g`r`a`d`e`b`o`o`k`?`"` `+` `n`e`w` `U`R`L`S`e`a`r`c`h`P`a`r`a`m`s`(`{` `g`r`o`u`p`I`d`:` `i`d` `}`)`,` `{` `s`i`g`n`a`l`:` `r`e`q`u`e`s`t`.`s`i`g`n`a`l` `}`)`
` ` ` ` ` ` `i`f` `(`!`r`e`s`.`o`k`)` `t`h`r`o`w` `n`e`w` `E`r`r`o`r`(`"`G`a`g`a`l` `m`e`m`u`a`t` `n`i`l`a`i`"`)`
` ` ` ` ` ` `c`o`n`s`t` `p`a`y`l`o`a`d` `=` `a`w`a`i`t` `r`e`s`.`j`s`o`n`(`)`
` ` ` ` ` ` `i`f` `(`!`p`a`y`l`o`a`d`.`d`a`t`a`)` `t`h`r`o`w` `n`e`w` `E`r`r`o`r`(`"`D`a`t`a` `n`i`l`a`i` `t`i`d`a`k` `t`e`r`s`e`d`i`a`"`)`
` ` ` ` ` ` `i`f` `(`!`r`e`q`u`e`s`t`.`s`i`g`n`a`l`.`a`b`o`r`t`e`d`)` `s`e`t`D`a`t`a`(`p`a`y`l`o`a`d`.`d`a`t`a`)`
` ` ` ` `}` `c`a`t`c`h` `{`
` ` ` ` ` ` `i`f` `(`!`r`e`q`u`e`s`t`.`s`i`g`n`a`l`.`a`b`o`r`t`e`d`)` `s`e`t`F`a`i`l`u`r`e`(`"`N`i`l`a`i` `k`e`l`a`s` `b`e`l`u`m` `b`i`s`a` `d`i`m`u`a`t`.` `C`o`b`a` `l`a`g`i`.`"`)`
` ` ` ` `}` `f`i`n`a`l`l`y` `{`
` ` ` ` ` ` `i`f` `(`!`r`e`q`u`e`s`t`.`s`i`g`n`a`l`.`a`b`o`r`t`e`d`)` `s`e`t`L`o`a`d`i`n`g`(`f`a`l`s`e`)`
` ` ` ` `}`
` ` `}`,` `[`]`)`
`
` ` `u`s`e`E`f`f`e`c`t`(`(`)` `=`>` `{`
` ` ` ` `c`o`n`s`t` `r`e`q`u`e`s`t` `=` `n`e`w` `A`b`o`r`t`C`o`n`t`r`o`l`l`e`r`(`)`
` ` ` ` `s`e`t`F`a`i`l`u`r`e`(`n`u`l`l`)`
` ` ` ` `s`e`t`L`o`a`d`i`n`g`(`t`r`u`e`)`
` ` ` ` `f`e`t`c`h`(`"`/`a`p`i`/`g`u`r`u`/`g`r`a`d`e`b`o`o`k`"`,` `{` `s`i`g`n`a`l`:` `r`e`q`u`e`s`t`.`s`i`g`n`a`l` `}`)`
` ` ` ` ` ` `.`t`h`e`n`(`r`e`s`p`o`n`s`e` `=`>` `{`
` ` ` ` ` ` ` ` `i`f` `(`!`r`e`s`p`o`n`s`e`.`o`k`)` `t`h`r`o`w` `n`e`w` `E`r`r`o`r`(`"`D`a`f`t`a`r` `k`e`l`a`s` `t`i`d`a`k` `t`e`r`s`e`d`i`a`"`)`
` ` ` ` ` ` ` ` `r`e`t`u`r`n` `r`e`s`p`o`n`s`e`.`j`s`o`n`(`)`
` ` ` ` ` ` `}`)`
` ` ` ` ` ` `.`t`h`e`n`(`(`{` `d`a`t`a`:` `a`v`a`i`l`a`b`l`e`G`r`o`u`p`s` `}`:` `{` `d`a`t`a`:` `G`r`o`u`p`[`]` `}`)` `=`>` `{`
` ` ` ` ` ` ` ` `i`f` `(`r`e`q`u`e`s`t`.`s`i`g`n`a`l`.`a`b`o`r`t`e`d`)` `r`e`t`u`r`n`
` ` ` ` ` ` ` ` `s`e`t`G`r`o`u`p`s`(`a`v`a`i`l`a`b`l`e`G`r`o`u`p`s`)`
` ` ` ` ` ` ` ` `c`o`n`s`t` `r`e`q`u`e`s`t`e`d`I`d` `=` `n`e`w` `U`R`L`S`e`a`r`c`h`P`a`r`a`m`s`(`w`i`n`d`o`w`.`l`o`c`a`t`i`o`n`.`s`e`a`r`c`h`)`.`g`e`t`(`"`g`r`o`u`p`I`d`"`)`
` ` ` ` ` ` ` ` `c`o`n`s`t` `m`a`t`c`h` `=` `a`v`a`i`l`a`b`l`e`G`r`o`u`p`s`.`f`i`n`d`(`g`r`o`u`p` `=`>` `g`r`o`u`p`.`i`d` `=`=`=` `r`e`q`u`e`s`t`e`d`I`d`)`
` ` ` ` ` ` ` ` `i`f` `(`m`a`t`c`h`)` `v`o`i`d` `l`o`a`d`G`r`o`u`p`(`m`a`t`c`h`.`i`d`)`
` ` ` ` ` ` ` ` `e`l`s`e` `s`e`t`L`o`a`d`i`n`g`(`f`a`l`s`e`)`
` ` ` ` ` ` `}`)`
` ` ` ` ` ` `.`c`a`t`c`h`(`(`)` `=`>` `{`
` ` ` ` ` ` ` ` `i`f` `(`r`e`q`u`e`s`t`.`s`i`g`n`a`l`.`a`b`o`r`t`e`d`)` `r`e`t`u`r`n`
` ` ` ` ` ` ` ` `s`e`t`F`a`i`l`u`r`e`(`"`D`a`f`t`a`r` `k`e`l`a`s` `b`e`l`u`m` `b`i`s`a` `d`i`m`u`a`t`.` `C`o`b`a` `l`a`g`i`.`"`)`
` ` ` ` ` ` ` ` `s`e`t`L`o`a`d`i`n`g`(`f`a`l`s`e`)`
` ` ` ` ` ` `}`)`
` ` ` ` `r`e`t`u`r`n` `(`)` `=`>` `{`
` ` ` ` ` ` `r`e`q`u`e`s`t`.`a`b`o`r`t`(`)`
` ` ` ` ` ` `g`r`o`u`p`R`e`q`u`e`s`t`.`c`u`r`r`e`n`t`?`.`a`b`o`r`t`(`)`
` ` ` ` `}`
` ` `}`,` `[`l`o`a`d`G`r`o`u`p`,` `r`e`l`o`a`d`]`)`

  const filteredStudents = data?.students?.filter((s: any) =>
    s.fullName.toLowerCase().includes(search.toLowerCase())
  ) || []

  const columns = view === "kategori" ? data?.kategoris || [] : data?.penugasans || []

  const exportCSV = () => {
    if (!data) return
    if (view === "kategori") {
      const headers = ["Nama", ...data.kategoris.map((k: any) => k.nama), "Rata-rata"]
      const rows = filteredStudents.map((s: any) => [
        s.fullName,
        ...data.kategoris.map((k: any) => {
          const score = s.scores?.[data.kategoris.indexOf(k)]
          return score?.skor ?? ""
        }),
        s.overall ?? "",
      ])
      const csv = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\n")
      const blob = new Blob([csv], { type: "text/csv" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url; a.download = `gradebook-${selectedGroup}-kategori.csv`; a.click()
      URL.revokeObjectURL(url)
    } else {
      const headers = ["Nama", ...data.penugasans.map((p: any) => p.title)]
      const rows = filteredStudents.map((s: any) => [
        s.fullName,
        ...data.penugasans.map((p: any) => {
          const prog = s.progress.find((sp: any) => sp.unitId === p.unitId)
          return prog?.completed ? (prog.score || "✓") : "-"
        }),
      ])
      const csv = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\n")
      const blob = new Blob([csv], { type: "text/csv" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url; a.download = `gradebook-${selectedGroup}-penugasan.csv`; a.click()
      URL.revokeObjectURL(url)
    }
  }

  const exportDOCX = async () => {
    const res = await fetch(`/api/guru/nilai/export?groupId=${selectedGroup}&format=docx&view=${view}`)
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url; a.download = `gradebook-${selectedGroup}-${view}.docx`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-gradient-to-br from-emerald-600 via-green-600 to-teal-700 rounded-2xl p-5 text-white mb-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-bold text-lg">Buku Nilai</p>
            <p className="text-sm text-emerald-200 mt-0.5">
              Pilih kelas untuk melihat nilai kuis, latihan Bank Soal, tugas, dan kategori penilaian.
            </p>
          </div>
          <BookOpen size={24} />
        </div>
      </div>

      {/* Class buttons */}
      <div className="flex gap-2 mb-5 flex-wrap">
        {groups.map(g => (
          <button key={g.id} onClick={() => loadGroup(g.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all text-sm font-medium ${
              selectedGroup === g.id
                ? "bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm"
                : "bg-white border-slate-200 text-slate-600 hover:border-emerald-200"
            }`}>
            <Users size={15} />
            {g.name}
            <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">{g.grade}</span>
          </button>
        ))}
        {groups.length === 0 && !loading && !failure && (
          <p className="text-sm text-gray-400">Belum ada kelas. Buat kelas dulu di KelasKu.</p>
        )}
      </div>

      {failure && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-bc-text" role="alert">
          <p className="text-sm">{failure}</p>
          <Button type="button" variant="secondary" onClick={() => {
            if (selectedGroup) void loadGroup(selectedGroup)
            else setReload(value => value + 1)
          }}>Coba lagi</Button>
        </div>
      )}

      {selectedGroup && !failure && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex justify-center py-20">
              <div className="animate-spin w-7 h-7 border-[3px] border-emerald-500 border-t-transparent rounded-full" />
            </div>
          ) : data ? (
            <>
              {/* Toolbar */}
              <div className="p-4 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap">
                <div className="relative flex-1 max-w-xs">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="Cari siswa..."
                    className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-400" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant={view === "kuis" ? "accent" : "secondary"}
                    aria-pressed={view === "kuis"} onClick={() => setView("kuis")}>Kuis &amp; Latihan</Button>
                  {/* View toggle */}
                  <div className="flex bg-gray-100 rounded-lg p-0.5 text-xs">
                    <button onClick={() => setView("kategori")}
                      className={`px-3 py-1.5 rounded-md font-medium transition-all ${
                        view === "kategori" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-700"
                      }`}>
                      Per Kategori
                    </button>
                    <button onClick={() => setView("penugasan")}
                      className={`px-3 py-1.5 rounded-md font-medium transition-all ${
                        view === "penugasan" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-700"
                      }`}>
                      Per Tugas
                    </button>
                  </div>
                  {/* Export */}
                  {view !== "kuis" && <div className="relative group">
                    <button onClick={exportCSV}
                      className="flex items-center gap-1.5 px-3.5 py-2 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold hover:bg-gray-50 transition-all">
                      <Download size={14} /> CSV
                    </button>
                  </div>}
                </div>
              </div>

              {/* Stats bar (kategori view only) */}
              {view === "kategori" && data.kategoriStats?.length > 0 && (
                <div className="px-4 py-3 border-b border-gray-50 bg-emerald-50/30">
                  <div className="flex gap-4 flex-wrap text-xs">
                    {data.kategoriStats.map((stat: any) => (
                      <div key={stat.id} className="flex items-center gap-2 bg-white rounded-lg px-3 py-1.5 border border-emerald-100">
                        <span className="font-semibold text-gray-600">{stat.nama}:</span>
                        <span className="text-emerald-600 font-bold">Rata {stat.average}</span>
                        <span className="text-gray-400">Tertinggi {stat.max}</span>
                        <span className="text-gray-400">Terendah {stat.min}</span>
                        <span className="text-gray-400">({stat.count} nilai)</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {view === "kuis" ? (
                <QuizScores key={selectedGroup} quizzes={data.quizzes ?? []} students={filteredStudents} />
              ) : <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left py-3 px-4 font-semibold text-gray-600 text-xs sticky left-0 bg-gray-50 min-w-[160px]">Nama Siswa</th>
                      {columns.map((col: any) => (
                        <th key={col.id} className="text-center py-3 px-3 font-semibold text-gray-600 text-xs min-w-[90px]">
                          <span className="truncate block max-w-[120px] mx-auto">{col.title || col.nama}</span>
                        </th>
                      ))}
                      <th className="text-center py-3 px-3 font-semibold text-emerald-700 text-xs bg-emerald-50/50 min-w-[70px]">Rata-rata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length + 2} className="text-center py-12 text-sm text-gray-400">
                          <Users size={24} className="mx-auto mb-2 text-gray-300" />
                          Tidak ada siswa
                        </td>
                      </tr>
                    ) : filteredStudents.map((student: any) => (
                      <tr key={student.id} className="border-b border-gray-50 hover:bg-emerald-50/20 transition-colors">
                        <td className="py-2.5 px-4 sticky left-0 bg-white hover:bg-emerald-50/20">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-green-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                              {student.fullName.charAt(0)}
                            </div>
                            <span className="text-sm font-medium text-gray-800 truncate">{student.fullName}</span>
                          </div>
                        </td>
                        {view === "kategori"
                          ? data.kategoris.map((k: any) => {
                              const score = student.scores?.[data.kategoris.indexOf(k)]
                              return (
                                <td key={k.id} className="text-center py-2.5 px-3 relative group">
                                  {score ? (
                                    <span className={`inline-block text-xs font-bold px-2 py-1 rounded ${getColor(score.skor)} bg-gray-50`}
                                      title={score.keterangan || score.sumberType}>
                                      {score.skor}
                                      <span className="text-[8px] text-gray-400 ml-1">({score.count})</span>
                                    </span>
                                  ) : (
                                    <span className="text-xs text-gray-300">—</span>
                                  )}
                                </td>
                              )
                            })
                          : data.penugasans.map((p: any) => {
                              const prog = student.progress.find((sp: any) => sp.unitId === p.unitId)
                              return (
                                <td key={p.id} className="text-center py-2.5 px-2">
                                  {prog?.completed ? (
                                    <span className={`text-xs font-bold ${
                                      (prog.score || 0) >= 80 ? "text-emerald-600" :
                                      (prog.score || 0) >= 60 ? "text-amber-600" : "text-red-500"
                                    }`}>
                                      {prog.score || "✓"}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-gray-300">—</span>
                                  )}
                                </td>
                              )
                            })
                        }
                        <td className={`text-center py-2.5 px-3 font-bold text-xs ${getColor(student.overall)} bg-emerald-50/30`}>
                          {student.overall ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}
            </>
          ) : (
            <div className="p-12 text-center text-sm text-gray-400">Tidak ada data</div>
          )}
        </div>
      )}

      {!selectedGroup && !loading && !failure && (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <BarChart3 size={32} className="mx-auto mb-3 text-gray-300" />
          <p className="text-gray-500 font-medium">Pilih kelas untuk melihat Buku Nilai</p>
          <p className="text-xs text-gray-400 mt-1">Gunakan Kuis & Latihan untuk membaca hasil Bank Soal.</p>
        </div>
      )}
    </div>
  )
}
