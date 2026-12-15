import { layani } from "@/lib/rekan/dari-sesi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return layani({ nama: "admin-status" }, req);
}
