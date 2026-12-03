import { db } from "@/lib/db";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { sendMail } from "@/lib/webinar/mailer";
import { confirmationMail, reminderMail, whatsappConfirmationText } from "@/lib/webinar/messages";

function phoneTail(phone: string): string {
  return phone.replace(/\D/g, "").slice(-4);
}

/** Surel konfirmasi + penanda WhatsApp. Aman diulang: yang sudah SENT dilewati. */
export async function notifyWebinarPaid(transaksiId: string): Promise<void> {
  const reg = await db.webinarRegistration.findFirst({
    where: { transaksiId, status: "PAID" },
    include: { event: true },
  });
  if (!reg || reg.confirmationEmailStatus === "SENT") return;
  const spec = getWebinarSpec(reg.event.slug);
  if (!spec) return;

  const draft = confirmationMail(reg.namaLengkap, spec);
  const result = await sendMail({ to: reg.email, subject: draft.subject, text: draft.text });
  // Tidak ada penyedia WhatsApp di repo. Pesan disiapkan, tidak dikirim.
  const wa = whatsappConfirmationText(reg.namaLengkap, spec);
  console.info("[webinar] whatsapp placeholder", { tail: phoneTail(reg.whatsapp), chars: wa.length });

  await db.webinarRegistration.update({
    where: { id: reg.id },
    data: {
      confirmationEmailStatus: result,
      confirmationEmailSentAt: result === "SENT" ? new Date() : null,
      whatsappStatus: "PLACEHOLDER",
    },
  });
}

export async function sendWebinarReminders(eventId: string): Promise<{ sent: number; failed: number; skipped: number }> {
  const event = await db.webinarEvent.findUnique({ where: { id: eventId } });
  if (!event?.eventLink) return { sent: 0, failed: 0, skipped: 0 };
  const spec = getWebinarSpec(event.slug);
  if (!spec) return { sent: 0, failed: 0, skipped: 0 };

  const rows = await db.webinarRegistration.findMany({
    where: { eventId, status: "PAID", reminderEmailStatus: { not: "SENT" } },
    take: 500,
    orderBy: { paidAt: "asc" },
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of rows) {
    const draft = reminderMail(row.namaLengkap, spec, event.eventLink);
    const result = await sendMail({ to: row.email, subject: draft.subject, text: draft.text });
    if (result === "SENT") sent += 1;
    else if (result === "FAILED") failed += 1;
    else skipped += 1;
    await db.webinarRegistration.update({
      where: { id: row.id },
      data: {
        reminderEmailStatus: result,
        reminderEmailSentAt: result === "SENT" ? new Date() : null,
      },
    });
  }
  return { sent, failed, skipped };
}

export async function resendConfirmations(eventId: string): Promise<{ sent: number; failed: number; skipped: number }> {
  const rows = await db.webinarRegistration.findMany({
    where: { eventId, status: "PAID", confirmationEmailStatus: { not: "SENT" } },
    take: 500,
  });
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of rows) {
    await notifyWebinarPaid(row.transaksiId || "");
    const after = await db.webinarRegistration.findUnique({
      where: { id: row.id },
      select: { confirmationEmailStatus: true },
    });
    if (after?.confirmationEmailStatus === "SENT") sent += 1;
    else if (after?.confirmationEmailStatus === "FAILED") failed += 1;
    else skipped += 1;
  }
  return { sent, failed, skipped };
}
