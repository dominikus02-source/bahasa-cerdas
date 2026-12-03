import { randomBytes } from "crypto";

export interface CertificateGate {
  status: string;
  attendanceStatus: string;
  evaluationSubmittedAt: Date | null;
}

/** Sertifikat hanya setelah lunas, hadir, dan evaluasi terkirim. */
export function canIssueCertificate(row: CertificateGate): boolean {
  return row.status === "PAID" && row.attendanceStatus === "HADIR" && row.evaluationSubmittedAt != null;
}

export function newCertificateNumber(year: number, rand: () => string = () => randomBytes(3).toString("hex").toUpperCase()): string {
  return `BC-WB-${year}-${rand()}`;
}
