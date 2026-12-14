"use client"

import { useState } from "react"
import { ClipboardList } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import type { QuizDisplayScore } from "@/lib/teacher/gradebook-quiz-scores"

export type GradebookStudent = { id: string; fullName: string }
export type GradebookQuiz = {
  id: string
  assignedAt: string
  title: string
  results: { userId: string; result: QuizDisplayScore }[]
}

const day = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })
const scoreFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 })

function displayStatus(result: QuizDisplayScore | undefined) {
  if (!result) return "Belum mengerjakan"
  if (result.state === "in-progress") return "Sedang mengerjakan"
  if (result.state === "manual-review") return "Menunggu penilaian"
  return "Sudah dinilai"
}

export function QuizScores({ quizzes, students }: { quizzes: GradebookQuiz[]; students: GradebookStudent[] }) {
  const [selectedId, setSelectedId] = useState("")
  const quiz = quizzes.find((item) => item.id === selectedId) ?? quizzes[0]
  if (!quiz) {
    return <EmptyState icon={<ClipboardList aria-hidden="true" />} title="Belum ada kuis atau latihan di kelas ini" description="Kirim latihan dari Bank Soal atau pilih Per Kategori untuk melihat nilai lain." />
  }
  const results = new Map(quiz.results.map(({ userId, result }) => [userId, result]))
  return (
    <div className="space-y-4 p-4 text-bc-text">
      <div className="grid gap-2">
        <label className="text-sm font-semibold" htmlFor="gradebook-quiz">Pilih latihan atau kuis</label>
        <select id="gradebook-quiz" className="ui-input min-h-12 min-w-0 max-w-full" value={quiz.id}
          onChange={(event) => setSelectedId(event.target.value)}>
          {quizzes.map(item => (
            <option value={item.id} key={item.id}>{item.title} ({day.format(new Date(item.assignedAt))})</option>
          ))}
        </select>
        <p className="break-words text-sm font-semibold">{quiz.title}</p>
        <p className="text-sm text-bc-text-2">Nilai dari kiriman terakhir. Tanda pisah berarti belum ada nilai, bukan nol.</p>
      </div>
      <div className="overflow-hidden rounded-bc-sm border border-bc-line">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-bc-surface-2">
            <tr>
              <th scope="col" className="w-[47%] p-2 text-left">Nama siswa</th>
              <th scope="col" className="w-[20%] p-2 text-center">Nilai</th>
              <th scope="col" className="p-2 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {students.length ? students.map(student => {
              const result = results.get(student.id)
              return (
                <tr className="border-t border-bc-line" key={student.id}>
                  <th scope="row" className="break-words p-2 text-left font-medium">{student.fullName}</th>
                  <td className="p-2 text-center font-semibold tabular-nums">{result?.state === "scored" ? scoreFormat.format(result.score) : "—"}</td>
                  <td className="break-words p-2 text-bc-text-2">{displayStatus(result)}</td>
                </tr>
              )
            }) : <tr><td colSpan={3} className="p-4 text-center text-bc-text-2">Tidak ada siswa yang cocok.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
