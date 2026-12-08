import "server-only";
import { realpath, stat } from "node:fs/promises";
import { cariPptPilot } from "./pilot-ppt";

const DIR = "/run/bc-ppt-preview";
const MAX_PDF = 30 * 1024 * 1024;
export async function filePptPilot(id: string) {
  if (!cariPptPilot(id)) return null;
  const path = `${DIR}/${id}.pdf`;
  try {
    if (await realpath(path) !== path) return null;
    const s = await stat(path);
    return s.isFile() && s.size > 5 && s.size <= MAX_PDF ? path : null;
  } catch {
    return null;
  }
}
