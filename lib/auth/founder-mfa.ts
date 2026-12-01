// Kosong berarti seluruh founder. Untuk pilot, isi satu email di env server.
export function needsFounderTotp(
  user: { isFounder: boolean; email: string },
  claims: { aal?: unknown; amr?: unknown },
  pilot = process.env.FOUNDER_MFA_PILOT_EMAIL,
) {
  if (!user.isFounder) return false;
  if (pilot?.trim() && user.email.toLowerCase() !== pilot.trim().toLowerCase()) return false;
  const verified = Array.isArray(claims.amr) && claims.amr.some(
    entry => {
      const method = typeof entry === "string" ? entry : entry?.method;
      return method === "totp" || method === "mfa/totp";
    },
  );
  return claims.aal !== "aal2" || !verified;
}
