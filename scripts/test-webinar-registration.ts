/**
 * Webinar Literasi Bernalar — jendela, validasi, premium, webhook, surel.
 * Tanpa basis data dan tanpa jaringan.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import { CEO_PUBLIC_NAME, WEBINAR_FEE, WEBINAR_PREMIUM_DAYS, getWebinarSpec } from "../lib/webinar/catalog";
import { isFull, resolveCapacity, seatsTaken } from "../lib/webinar/capacity";
import { canIssueCertificate, newCertificateNumber } from "../lib/webinar/certificate";
import { codesMatch } from "../lib/webinar/codes";
import { toCsv } from "../lib/webinar/csv";
import { allowLocal } from "../lib/webinar/local-limit";
import { confirmationMail, reminderMail } from "../lib/webinar/messages";
import { isWebinarOrderId, newWebinarOrderId } from "../lib/webinar/order";
import { extendPremiumUntil, premiumGrantForRole } from "../lib/webinar/premium";
import { parseAttendanceCode, parseEventLink } from "../lib/webinar/settings";
import { parseRegistration } from "../lib/webinar/validate";
import { formatWib, resolveWindow, wib, windowState } from "../lib/webinar/window";

let passed = 0;
let failed = 0;
function assert(cond: boolean, name: string) {
  if (cond) passed += 1;
  else {
    failed += 1;
    console.error(`  ✗ ${name}`);
  }
}

const root = resolve(__dirname, "..");
const src = (path: string) => readFileSync(resolve(root, path), "utf8");

const validBody = {
  namaLengkap: "Siti Aminah",
  email: "SITI@Sekolah.ID",
  whatsapp: "081234567890",
  peran: "GURU",
  jenjang: "SMP",
  instansi: "SMP Negeri 1",
  kabupatenKota: "Sleman",
  provinsi: "DI Yogyakarta",
  consent: true,
};

function main() {
  const spec = getWebinarSpec("literasi-bernalar");
  assert(!!spec && spec.feeAmount === WEBINAR_FEE && spec.premiumDays === WEBINAR_PREMIUM_DAYS, "katalog biaya 25000 dan premium 30 hari");
  assert(spec?.speakers[1]?.name === CEO_PUBLIC_NAME && !spec.speakers.some((s) => s.name.includes("Heru")), "nama CEO di katalog adalah Dominikus Wahyu");
  assert(wib(2026, 12, 5, 0, 0).toISOString() === "2026-12-04T17:00:00.000Z", "buka 5 Des 00.00 WIB");
  assert(wib(2026, 12, 16, 21, 0).toISOString() === "2026-12-16T14:00:00.000Z", "tutup 16 Des 21.00 WIB");
  assert(wib(2026, 12, 17, 10, 0).toISOString() === "2026-12-17T03:00:00.000Z", "mulai 17 Des 10.00 WIB");

  const opens = wib(2026, 12, 5, 0, 0);
  const closes = wib(2026, 12, 16, 21, 0);
  assert(windowState(new Date(opens.getTime() - 1), opens, closes) === "BEFORE_OPEN", "satu milidetik sebelum buka ditolak");
  assert(windowState(opens, opens, closes) === "OPEN", "tepat waktu buka diterima");
  assert(windowState(closes, opens, closes) === "OPEN", "tepat waktu tutup masih diterima");
  assert(windowState(new Date(closes.getTime() + 1), opens, closes) === "CLOSED", "setelah tutup ditolak");
  assert(windowState(wib(2026, 12, 4, 12, 0), opens, closes) === "BEFORE_OPEN", "4 Des belum buka");

  const early = resolveWindow(
    { registrationOpensAt: opens, registrationClosesAt: closes },
    wib(2026, 12, 3, 9, 0),
    { WEBINAR_REGISTRATION_OPENS_AT: "2026-12-01T00:00:00+07:00" }
  );
  assert(early.state === "OPEN", "variabel lingkungan membuka uji bayar sebelum 5 Des");
  const restored = resolveWindow({ registrationOpensAt: opens, registrationClosesAt: closes }, wib(2026, 12, 3, 9, 0), {});
  assert(restored.state === "BEFORE_OPEN", "tanpa variabel, 3 Des tetap tertutup");

  const ok = parseRegistration(validBody);
  assert(ok.ok && ok.data.email === "siti@sekolah.id" && ok.data.whatsapp === "6281234567890", "email dinormalisasi dan WhatsApp jadi 62");
  assert(!parseRegistration({ ...validBody, consent: false }).ok, "tanpa persetujuan ditolak");
  assert(!parseRegistration({ ...validBody, whatsapp: "123" }).ok, "WhatsApp pendek ditolak");
  assert(!parseRegistration({ ...validBody, provinsi: "Planet Mars" }).ok, "provinsi di luar daftar ditolak");
  assert(parseRegistration({ ...validBody, website: "https://spam.test" }).ok === false, "honeypot ditolak");
  const noPass = parseRegistration({ ...validBody, password: "" });
  assert(noPass.ok && noPass.data.password === undefined, "kata sandi kosong tidak ikut");

  const now = new Date("2026-12-10T00:00:00.000Z");
  const stacked = extendPremiumUntil(new Date("2026-12-20T00:00:00.000Z"), now, 30);
  assert(stacked.toISOString() === "2027-01-19T00:00:00.000Z", "premium menumpuk di masa aktif");
  const fresh = extendPremiumUntil(new Date("2026-01-01T00:00:00.000Z"), now, 30);
  assert(fresh.getTime() - now.getTime() === 30 * 24 * 60 * 60 * 1000, "masa lewat tidak ditumpuk");
  assert(premiumGrantForRole("GURU").aiCreditsMonthly === 500 && premiumGrantForRole("MURID").aiCreditsMonthly === 0, "kredit hanya untuk guru");
  assert(premiumGrantForRole("UMUM").planId === "UMUM_PREMIUM_MONTHLY", "akun umum dapat paket umum");

  assert(seatsTaken(10, 3, false) === 13 && seatsTaken(10, 3, true) === 12, "kursi menghitung antrean orang lain");
  assert(!isFull(null, 1000) && isFull(12, 12) && !isFull(12, 11), "kuota kosong tidak membatasi");
  assert(resolveCapacity(null, "40") === 40 && resolveCapacity(10, "0") === 10, "kuota lingkungan hanya bilangan sah");

  assert(!canIssueCertificate({ status: "PAID", attendanceStatus: "BELUM", evaluationSubmittedAt: now }), "belum hadir tidak dapat sertifikat");
  assert(!canIssueCertificate({ status: "PAID", attendanceStatus: "HADIR", evaluationSubmittedAt: null }), "tanpa evaluasi tidak dapat sertifikat");
  assert(!canIssueCertificate({ status: "PENDING_PAYMENT", attendanceStatus: "HADIR", evaluationSubmittedAt: now }), "belum lunas tidak dapat sertifikat");
  assert(canIssueCertificate({ status: "PAID", attendanceStatus: "HADIR", evaluationSubmittedAt: now }), "lunas, hadir, dan evaluasi membuka sertifikat");
  assert(/^BC-WB-2026-[A-F0-9]{6}$/.test(newCertificateNumber(2026, () => "AB12CD")), "format nomor sertifikat");
  assert(codesMatch("ab12", "AB12") && !codesMatch("AB12", "AB13") && !codesMatch("AB12", "AB123"), "kode kehadiran dibandingkan utuh");

  const link = parseEventLink("https://ruang.bahasacerdas.com/literasi");
  assert(link.ok && link.value?.startsWith("https://"), "tautan https diterima");
  assert(!parseEventLink("http://ruang.example").ok && !parseEventLink("javascript:alert(1)").ok, "tautan non-https ditolak");
  assert(parseAttendanceCode("ab12").ok && parseAttendanceCode("ab12").value === "AB12", "kode kehadiran dijadikan huruf besar");
  assert(!parseAttendanceCode("ab").ok, "kode terlalu pendek ditolak");

  const mail = confirmationMail("Siti", spec!);
  const reminder = reminderMail("Siti", spec!, "https://ruang.example/x");
  assert(mail.text.includes("E-sertifikat 2 JP.") && !mail.text.includes("ditandatangani") && mail.text.includes("Premium") && mail.text.includes("H-1"), "surel konfirmasi memuat e-sertifikat singkat, premium, dan H-1");
  assert(reminder.text.includes("E-sertifikat 2 JP.") && !reminder.text.includes("ditandatangani"), "pengingat memakai kalimat manfaat yang sama");
  assert(!/zoom|google meet|gmeet|heru cahyadi/i.test(mail.text + reminder.text), "surel tidak menyebut ruang video lain atau nama lengkap CEO");
  assert(reminder.text.includes("https://ruang.example/x"), "pengingat memuat tautan ruang");
  assert(formatWib(opens).includes("WIB"), "label waktu memakai WIB");

  const order = newWebinarOrderId(1_700_000_000_000);
  assert(isWebinarOrderId(order) && order.length <= 40, "order id aman untuk Midtrans");
  assert(allowLocal("uji", 2, 1000, 10) && allowLocal("uji", 2, 1000, 11) && !allowLocal("uji", 2, 1000, 12), "batas lokal menolak percobaan ketiga");

  const csv = toCsv([{ nama: '=cmd|"a"', email: "siti@sekolah.id" }]);
  assert(csv.includes(`"'=cmd|""a"""`) && csv.startsWith("\"nama\""), "csv menetralkan rumus");

  const webhook = src("lib/payments/midtrans-notification.ts");
  const webhookRoute = src("app/api/payment/webhook/route.ts");
  const register = src("lib/webinar/register.ts");
  const page = src("components/webinar/WebinarPage.tsx");
  const adminRoute = src("app/api/admin/webinar/route.ts");
  assert(webhookRoute.indexOf("if (!verifyMidtransSignature(") < webhookRoute.indexOf("await processVerifiedMidtransNotification("), "tanda tangan dicek sebelum proses");
  assert(webhook.includes('transaksi.type === "WEBINAR"') && webhook.includes("applyWebinarSettlement("), "webhook lunas memanggil pemberian webinar");
  assert(webhook.indexOf("return applyWebinarSettlement(") < webhook.indexOf("await notifyWebinarPaid("), "surel dikirim setelah klaim, bukan di dalam klien");
  assert(webhook.includes("syncWebinarRefund("), "pengembalian dana menandai pendaftaran");
  assert(register.includes("rateLimitRoute(") && register.includes("allowLocal("), "pendaftaran memakai batas permintaan");
  assert(register.includes("finishUrl") && register.includes("/konfirmasi"), "Snap kembali ke halaman konfirmasi webinar");
  assert(!register.includes("console.log(parsed") && !page.includes("NEXT_PUBLIC_MIDTRANS_SERVER"), "kata sandi dan kunci server tidak masuk klien");
  assert(adminRoute.includes("withAdmin("), "admin webinar lewat withAdmin");
  const ui = [page, src("app/webinar/[slug]/page.tsx"), src("app/webinar/[slug]/konfirmasi/page.tsx"), src("app/webinar/[slug]/evaluasi/page.tsx"), src("components/webinar/EvaluasiForm.tsx"), src("lib/webinar/messages.ts")].join("\n");
  assert(!/zoom|google meet|gmeet|heru cahyadi|bahasa cerdas/i.test(ui), "antarmuka tidak menyebut ruang video lain atau merek terpisah");
  assert(page.includes("E-sertifikat 2 JP") && page.includes("Hadiah undian: Premium 3 bulan dan merchandise") && !page.includes("ditandatangani Dominikus Wahyu") && !page.includes("dikirim ke pemenang"), "kartu manfaat memakai kalimat singkat");

  console.log(failed === 0 ? `LULUS ${passed}` : `GAGAL ${failed} / ${passed + failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
