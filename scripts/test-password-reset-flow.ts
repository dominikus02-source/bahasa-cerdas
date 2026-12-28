import assert from "node:assert/strict";
import { changeRecoveredPassword, establishRecovery, readRecoveryTokens } from "../lib/auth/recovery-session";
import { readFileSync } from "node:fs";

const good = "#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery";
function mockAuth() {
  const state = { user: "fixture-a", valid: true, importError: false, updateError: false, signoutError: false, signoutThrows: false, imports: 0, gets: 0, updates: 0, signouts: 0, password: "old-password" };
  const user = () => ({ id: state.user });
  const auth = {
    async setSession(_tokens: {access_token: string; refresh_token: string}) {
      state.imports++;
      return state.importError
        ? { data: { session: null }, error: { status: 403 } }
        : { data: { session: { user: user() } }, error: null };
    },
    async getUser() {
      state.gets++;
      return state.valid ? { data: { user: user() }, error: null } : { data: { user: null }, error: { status: 403 } };
    },
    async updateUser({ password }: {password: string}) {
      state.updates++;
      if (state.updateError) return { data: { user: null }, error: { status: 500 } };
      state.password = password;
      return { data: { user: user() }, error: null };
    },
    async signOut(_options: {scope: "global"}) {
      state.signouts++;
      if (state.signoutThrows) throw new Error("fixture network failure");
      if (state.signoutError) return { error: { status: 503 } };
      state.valid = false;
      return { error: null };
    },
  };
  return { state, auth };
}

async function main() {
  const tokens = readRecoveryTokens("", good);
  assert.deepEqual(tokens, { access_token: "fixture-access", refresh_token: "fixture-refresh" });
  for (const [query, hash] of [
    ["", ""], ["", "#type=signup&access_token=x&refresh_token=y"],
    ["", "#type=recovery&access_token=x"], ["?error=bad", good],
    ["", good + "&error_code=otp_expired"], ["?code=ordinary-oauth", ""],
  ]) assert.equal(readRecoveryTokens(query, hash), null);
  const noLink = mockAuth(); // ordinary logged-in user is not a recovery proof
  assert.equal(await establishRecovery(noLink.auth, null), null);
  assert.equal(noLink.state.imports, 0);
  assert.equal(await changeRecoveredPassword(noLink.auth, "", "new-password"), "invalid");
  assert.equal(noLink.state.updates, 0);

  const expired = mockAuth();
  expired.state.importError = true;
  assert.equal(await establishRecovery(expired.auth, tokens), null);
  assert.equal(expired.state.gets, 0);
  assert.equal(expired.state.updates, 0);

  const provider = mockAuth();
  const identity = await establishRecovery(provider.auth, tokens);
  assert.equal(identity, "fixture-a");
  provider.state.user = "fixture-b";
  assert.equal(await changeRecoveredPassword(provider.auth, identity!, "new-password"), "invalid");
  assert.equal(provider.state.updates, 0);
  provider.state.user = "fixture-a";
  provider.state.updateError = true;
  assert.equal(await changeRecoveredPassword(provider.auth, identity!, "new-password"), "failed");
  assert.equal(provider.state.password, "old-password");
  assert.equal(provider.state.signouts, 0);
  provider.state.updateError = false;
  assert.equal(await changeRecoveredPassword(provider.auth, identity!, "new-password"), "changed");
  assert.equal(provider.state.password, "new-password"); // fixture can now authenticate with new password
  assert.equal(provider.state.signouts, 1);
  assert.equal(await changeRecoveredPassword(provider.auth, identity!, "other-password"), "invalid");
  assert.equal(provider.state.updates, 2); // one failed provider call, one successful call; no replay

  for (const throws of [false, true]) {
    const logout = mockAuth();
    const id = await establishRecovery(logout.auth, tokens);
    logout.state.signoutError = !throws;
    logout.state.signoutThrows = throws;
    assert.equal(await changeRecoveredPassword(logout.auth, id!, "new-pass"), "changed-signout-failed");
    assert.equal(logout.state.password, "new-pass");
    assert.equal(logout.state.updates, 1);
  }

  const page = readFileSync("app/(auth)/reset-password/page.tsx", "utf8");
  assert.match(page, /persistSession: false/);
  assert.match(page, /detectSessionInUrl: false/);
  assert.match(page, /storageKey: "bc-password-recovery-isolated"/);
  assert.doesNotMatch(page, /onAuthStateChange|@\/lib\/supabase\/client/);
  assert.match(page, /password !== confirm/);
  assert.match(page, /router.replace\("\/login\?reset=success"\)/);
  console.log("PASS: invalid/missing/reused recovery, account mismatch, provider failure, isolated success, sign-out failure");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
