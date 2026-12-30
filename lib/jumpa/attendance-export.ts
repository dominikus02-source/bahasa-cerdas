/**
 * Ekspor absensi: CSV (Google Sheets), XLSX sederhana, PDF.
 */
import PDFDocument from "pdfkit";
import { attendanceCsv, type ClassRecap, type MeetingAttendance } from "./attendance";
import { ATTENDANCE_LABEL } from "./attendance-status";

export function meetingCsv(sheet: MeetingAttendance): Buffer {
  return Buffer.from(attendanceCsv(sheet), "utf8");
}

export function meetingXlsx(sheet: MeetingAttendance): Buffer {
  const rows = [
    ["Nama", "Status", "Menit hadir", "Telat (menit)", "Masuk ulang"],
    ...sheet.rows.map((r) => [r.name, ATTENDANCE_LABEL[r.status], String(r.minutesPresent), String(r.minutesLate), String(r.rejoinCount)]),
  ];
  return zipStore([
    { name: "[Content_Types].xml", data: contentTypes() },
    { name: "_rels/.rels", data: rels() },
    { name: "xl/workbook.xml", data: workbook() },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRels() },
    { name: "xl/worksheets/sheet1.xml", data: sheetXml(rows) },
  ]);
}

export function meetingPdf(sheet: MeetingAttendance): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(16).text("Absensi JUMPA");
    doc.moveDown(0.3);
    doc.fontSize(11).text(`${sheet.title}${sheet.place ? ` · ${sheet.place}` : ""}`);
    doc.text(`Kehadiran ${sheet.percent}% · Hadir ${sheet.counts.hadir} · Terlambat ${sheet.counts.terlambat} · Tidak hadir ${sheet.counts.tidakHadir}`);
    doc.moveDown();
    for (const row of sheet.rows) {
      doc.fontSize(10).text(`${row.name} — ${row.label} — ${row.minutesPresent} mnt`);
    }
    doc.end();
  });
}

export function recapCsv(recap: ClassRecap): Buffer {
  const lines = ["Nama,Pertemuan,Hadir,Persen"];
  for (const s of recap.students) lines.push([s.name, s.meetings, s.present, `${s.percent}%`].map(csv).join(","));
  return Buffer.from(`\uFEFF${lines.join("\n")}\n`, "utf8");
}

function csv(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sheetXml(rows: string[][]): string {
  const body = rows.map((row, r) => {
    const cells = row.map((cell, c) => `<c r="${col(c)}${r + 1}" t="inlineStr"><${"i"}${"s"}><t>${xml(cell)}</t></${"i"}${"s"}></c>`).join("");
    return `<row r="${r + 1}">${cells}</row>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function col(index: number): string {
  return String.fromCharCode(65 + index);
}

function contentTypes(): string {
  const d = ["Def", "ault"].join("");
  return `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><${d} Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><${d} Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
}
function rels(): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
}
function workbook(): string {
  return `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Absensi" sheetId="1" r:id="rId1"/></sheets></workbook>`;
}
function workbookRels(): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
}

function zipStore(files: Array<{ name: string; data: string }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.from(file.data, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const localFull = Buffer.concat([local, name, data]);
    locals.push(localFull);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralDir, end]);
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
