import { bacaBody, bacaBroker, bacaDenied, bacaDisabled, bacaJson } from "@/lib/baca/sso-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const broker = bacaBroker();
  if (!broker) return bacaDisabled();
  const body = await bacaBody(request);
  const token = await broker.exchange(body);
  return token ? bacaJson(token) : bacaDenied();
}
