/**
 * Recovery must never use the shared login client: another tab can change its
 * cookie/session while a password reset is open. This client owns only the
 * explicit recovery session, and the verification result binds its user.
 */
type UserProof = { id: string };
type ErrorProof = { code?: string; status?: number };
type RecoveryAuth = {
  setSession(tokens: { access_token: string; refresh_token: string }): PromiseLike<{
    data: { session: { user: UserProof } | null }; error: ErrorProof | null;
  }>;
  getUser(): PromiseLike<{ data: { user: UserProof | null }; error: ErrorProof | null }>;
  updateUser(attributes: { password: string }): PromiseLike<{ data: { user: UserProof | null }; error: ErrorProof | null }>;
  signOut(options: { scope: "global" }): PromiseLike<{ error: ErrorProof | null }>;
};

export function readRecoveryTokens(search: string, hash: string) {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  if (query.has("error") || query.has("error_code") || fragment.has("error") || fragment.has("error_code")) return null;
  const access_token = fragment.get("access_token");
  const refresh_token = fragment.get("refresh_token");
  if (fragment.get("type") !== "recovery" || !access_token || !refresh_token) return null;
  return { access_token, refresh_token };
}

export async function establishRecovery(auth: RecoveryAuth, tokens: ReturnType<typeof readRecoveryTokens>) {
  if (!tokens) return null;
  try {
    const { data, error } = await auth.setSession(tokens);
    const intended = data.session?.user.id;
    if (error || !intended) return null;
    const verified = await auth.getUser();
    return !verified.error && verified.data.user?.id === intended ? intended : null;
  } catch {
    return null;
  }
}

export async function changeRecoveredPassword(auth: RecoveryAuth, intended: string, password: string): Promise<"changed" | "changed-signout-failed" | "invalid" | "failed"> {
  if (!intended) return "invalid";
  try {
    const verified = await auth.getUser();
    if (verified.error || verified.data.user?.id !== intended) return "invalid";
    const result = await auth.updateUser({ password });
    if (result.error) return result.error.code === "session_not_found" || result.error.status === 403 || result.error.status === 401 ? "invalid" : "failed";
    if (result.data.user?.id !== intended) return "invalid";
    // The password update is already successful. A failed sign-out is not a
    // failed password update; don't ask the user to retry the mutation.
    try {
      const signout = await auth.signOut({ scope: "global" });
      return signout.error ? "changed-signout-failed" : "changed";
    } catch {
      return "changed-signout-failed";
    }
  } catch {
    return "failed";
  }
}
