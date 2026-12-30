import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/auth/roles";
import { loadJumpaAccountPlan } from "@/lib/jumpa/account-plan";

export async function GET() {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const accountPlan = await loadJumpaAccountPlan(user.id);

    return NextResponse.json({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isFounder: user.isFounder,
      roleLabel: roleLabel(user.role, user.isFounder === true),
      jumpaTier: accountPlan.jumpaTier,
      jumpaTierLabel: accountPlan.jumpaTierLabel,
      plan: accountPlan.plan,
      planExpiresAt: accountPlan.planExpiresAt,
      planTrial: accountPlan.planTrial,
      xp: user.xp,
      level: user.level,
      coins: user.coins,
      streak: user.streak,
      avatar: user.avatar,
    });
  } catch (error) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
