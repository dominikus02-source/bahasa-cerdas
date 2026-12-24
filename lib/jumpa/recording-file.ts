import { lstat } from "node:fs/promises";
import { basename, join } from "node:path";
import { RECORDING_ROOT } from "@/lib/jumpa/recording";

export function recordingPath(roomId: string, filename: unknown): string | null {
  if (typeof filename !== "string") return null;
  const name = basename(filename);
  if (!name.startsWith(roomId + "-") || !name.endsWith(".mp4")) return null;
  return join(RECORDING_ROOT, name);
}

// Readiness is advisory. The download handler rechecks the actual open descriptor.
export async function recordingFileReady(roomId: string, filename: unknown): Promise<boolean> {
  const path = recordingPath(roomId, filename);
  if (!path) return false;
  try {
    const stat = await lstat(path);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}
