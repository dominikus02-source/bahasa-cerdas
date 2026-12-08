import "server-only";
import { aksesPilot } from "./pilot-access";
import { kodeBukuPilotAktif } from "./pilot-store";
import { bukuGuruAktif } from "./guru-rak";

export async function aksesEdisiBukuGuru(kode: string) {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") return null;
  const guru = await aksesPilot();
  if (!guru || guru.role !== "GURU") return null;
  return bukuGuruAktif(guru.role, await kodeBukuPilotAktif(guru.id), kode);
}
