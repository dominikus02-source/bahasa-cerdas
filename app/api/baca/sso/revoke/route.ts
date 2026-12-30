import { bacaBearer, bacaBroker, bacaDenied, bacaDisabled, bacaJson } from "@/lib/baca/sso-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const broker = bacaBroker();
  if (!broker) return bacaDisabled();
  return await broker.revoke(bacaBearer(request)) ? bacaJson({ ok: true }) : bacaDenied();
}
