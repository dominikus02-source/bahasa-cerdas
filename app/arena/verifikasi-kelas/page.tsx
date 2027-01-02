import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { serverRegularLane } from "@/lib/arena/regular-audience-server";
import { needsSafeRegularShell } from "@/lib/arena/regular-audience-entry";
import VerificationView from "./VerificationView";

export const dynamic = "force-dynamic";
export default async function VerificationPage() {
  const user = await getUser();
  if (!user) redirect("/arena/login");
  const lane = await serverRegularLane(user);
  if (!needsSafeRegularShell(lane)) redirect("/arena/game");
  return <VerificationView lane={lane} />;
}
