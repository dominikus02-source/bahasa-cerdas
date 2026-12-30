import { bacaBearer, bacaBroker, bacaDenied, bacaDisabled, bacaJson } from "@/lib/baca/sso-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const broker = bacaBroker();
  if (!broker) return bacaDisabled();
  const identity = await broker.introspect(bacaBearer(request));
  return identity ? bacaJson(identity) : bacaDenied();
}
