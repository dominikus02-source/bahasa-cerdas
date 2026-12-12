import "server-only";
import { aksesEdisiBukuGuru } from "./guru-rak-access";
import { gambarSlideFounder, jumlahSlideFounder } from "./founder-runtime";
import { cariPptPilot } from "./pilot-ppt";

export async function pptPilotBerizin(id: string) {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") return null;
  const ppt = cariPptPilot(id);
  return ppt && await aksesEdisiBukuGuru(ppt.kodeBuku) ? ppt : null;
}

export async function jumlahSlidePptPilot(id: string) {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") return null;
  const ppt = cariPptPilot(id);
  return ppt ? jumlahSlideFounder(ppt.kodeBuku, ppt.nomor) : null;
}

export function gambarPptPilot(ppt: NonNullable<ReturnType<typeof cariPptPilot>>, halaman: number) {
  return gambarSlideFounder(ppt.kodeBuku, ppt.nomor, halaman);
}
