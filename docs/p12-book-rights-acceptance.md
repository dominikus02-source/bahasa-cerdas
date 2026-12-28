# P12.4 — pemisahan hak Buku BCI (kontrak uji pilot, bukan kebijakan baru)

Scope: only synthetic accounts and loopback database `bc_serial_ci`. No production activation, payment, email, price, duration, public QR entitlement, or feature-flag change. Do not run against a production database.
Baseline e8ada67. Existing isolated workflow: `.github/workflows/buku-serial-qa.yml`, including the two serial migrations, `npx tsx scripts/test-buku-serial-store.ts` then `npx tsx scripts/test-buku-serial-pilot.ts`; pure role/edition and PPT route tests are `npx tsx scripts/test-buku-serial-guru-rak.ts`, `node scripts/test-buku-serial-ppt-route.mjs`. Use a fresh loopback DB per run.

## Current implementation checks (CI result required)
- QR companion/member route is independent of serial activation; QR integration is a separate P12 track. PR #309 was draft and its route is not in this baseline. No QR end-to-end test or PASS here.
- Wrong edition, unreleased/void code, and another account cannot take the claimed serial; every retry returns identical claim/dates. A guru with a student-owned code has no claim from that code.
- BONUS: already-paid simulated period (legacy user.premiumUntil input) precedes fixed calendar-WIB month, valid prior pilot bonus queues next. Nonpilot/unreleased state must not influence staging calculations; voided claims are schema-invalid. BUKU_SAJA has null bonus. Same serial retry with a later paid expiry preserves original interval. Actual paid-after behavior (or overlap resolution) is NOT decided.
- Expired simulated bonus does not remove the existing pilot edition claim. Existing role+edition checks still restrict PPT; no claim is an independent commercial teacher entitlement or paid Premium.
- Stage-only PPT route serves private slides/no-store after teacher and edition guards; participant with another edition or learner role denied. Founder read-only production preview policy remains unchanged.

## Proposed contract (not implemented / not PASS)
- `BookClaim`: scope PILOT; unique (batchId,label); learnerAccountId; SKU + edition; claimedAt. Membership/QR must never silently create one.
- `PremiumBonus`: scope PILOT; claimRef, beneficiaryAccountId, validFrom/validUntil (half-open interval); idempotent per claim/beneficiary. Separate from member access and real subscriptions; do not write User, Subscription or Midtrans.
- `TeacherMaterialsGrant`: scope PILOT; grantRef; guruAccountId; institutionRef; exact SKU + edition; validFrom/validUntil; status ACTIVE or REVOKED; approvedByRef. No learner serial consumption, no inferred grant on a teacher role or membership alone. Server derives actor and checks role, school, exact SKU, dates and revocation before every protected page/slide read.

Acceptance scenarios for later approved implementation, not claims of current product quality:
| Fixture | Proposed assertion |
|---|---|
| Member learner scans companion QR without serial | Content allowed only by explicit member QR rule; no serial claim, bonus, or teacher grant written |
| 30 copies / one class; 30 distinct learner-owned serials; verified teacher T in school S | A separate approved teacher grant authorizes T for ordered exact edition, no 31st learner serial required |
| Teacher T wrong edition; teacher U other school; learner; expired/revoked grant | No protected asset read; no content response; no entitlement created |
| Teacher term explicit fixture 2027-07-01 00:00 WIB to 2028-07-01 00:00 WIB | Before start denied; start inclusive; final millisecond allowed; end exclusive; early revocation denied. These example dates are NOT policy defaults |
| Same approved grant retried | Same grant reference and dates; no duplicate/extension or changed learner claim |
| Paid active canonical Subscription end differs from legacy premiumUntil | Current pilot reads only legacy date (gap); later approved integration must choose canonical policy and prove no economic over/under-credit |
| Paid after bonus claim | Current interval is fixed; overlap vs defer unused requires explicit policy approval before connection to real billing |
| Bonus expires | Teacher grant remains independent if term active; member QR follows separate policy; no automatic learner book expiry inferred |

Smallest next step: confirm teacher grant owner-approved boundaries and how school identity is verified, then introduce separate staging-only grant persistence/approval/read guard with day-boundary fixtures and deny-by-default. Do not enable in live environment. Confirm canonical paid-before/after business policy separately before any bonus integration.
