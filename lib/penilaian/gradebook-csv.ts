type Entry = { penugasanId: string; completed: boolean; score: number | null }

export function assignmentProgress(rows: Entry[], id: string): Entry | undefined {
  return rows.find(row => row.penugasanId === id)
}

export function assignmentValue(row?: Entry) {
  return row?.completed ? row.score ?? "✓" : "—"
}

function quoteCell(value: unknown) {
  if (typeof value === "number") return String(value)
  const text = String(value ?? "")
  const literal = /^[\s\u0000-\u001f]*[=+@-]/u.test(text) ? "'" + text : text
  return '"' + literal.replaceAll('"', '""') + '"'
}

export function gradebookCsv(headers: unknown[], rows: unknown[][]) {
  return "\uFEFF" + [headers, ...rows].map(row => row.map(quoteCell).join(",")).join("\r\n")
}
