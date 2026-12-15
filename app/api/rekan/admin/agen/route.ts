import { layani } from "@/lib/rekan/dari-sesi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return layani({ nama: "admin-agen" }, req);
}
