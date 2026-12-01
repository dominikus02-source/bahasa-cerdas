export type MailResult = "SENT" | "FAILED" | "SKIPPED_NO_PROVIDER";

export interface OutboundMail {
  to: string;
  subject: string;
  text: string;
}

function resendKey(env: Record<string, string | undefined>): string {
  const direct = (env.RESEND_API_KEY || "").trim();
  if (direct && !direct.includes("your-resend")) return direct;
  const user = (env.SMTP_USER || "").trim();
  const pass = (env.SMTP_PASS || "").trim();
  if (user === "resend" && pass && !pass.includes("your-resend")) return pass;
  return "";
}

/** Kirim surel lewat API Resend bila kunci sudah ada. Tanpa kunci, tidak melempar. */
export async function sendMail(mail: OutboundMail, env: Record<string, string | undefined> = process.env): Promise<MailResult> {
  const key = resendKey(env);
  if (!key) return "SKIPPED_NO_PROVIDER";
  const from = (env.EMAIL_FROM || "BahasaCerdas <noreply@bahasacerdas.com>").trim();
  const replyTo = (env.EMAIL_REPLY_TO || env.SUPPORT_EMAIL || "").trim();
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      console.error("[webinar] surel gagal", { status: res.status });
      return "FAILED";
    }
    return "SENT";
  } catch (err) {
    console.error("[webinar] surel gagal", { message: err instanceof Error ? err.message : "unknown" });
    return "FAILED";
  }
}
