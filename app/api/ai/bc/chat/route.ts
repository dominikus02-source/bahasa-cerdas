/**
 * POST /api/ai/bc/chat — AI BC 2.1 Chat (SSE streaming)
 *
 * AI BC — Teman cerdas untuk belajar dan mengajar Bahasa Indonesia.
 *
 * Desain (Phase 5.3 + 2.1 role-safe):
 * - Peran pengguna DITENTUKAN DARI SESI (server-side) — payload klien
 *   TIDAK pernah membawa peran/mode. Tidak ada mode switch manual.
 * - Pemetaan role-safe (getPersonaForUser): MURID → Teman Belajarmu,
 *   GURU → Teman Guru, FOUNDER (isFounder) → Assistant Profesional,
 *   ADMIN → Assistant Profesional, unknown → netral. getPersonaForRole
 *   (legacy) dipertahankan untuk kompatibilitas API & pengujian.
 * - Prompt-builder guard (buildPersonaPrompt): peran MURID TIDAK pernah
 *   menerima kapabilitas guru — kebocoran melempar error (fail-loud).
 * - Pengetahuan resmi (buildBcKnowledgeBlock): identitas SSOT + peta produk.
 * - Konteks ringkas best-effort per pengguna (lib/ai-bc/context.ts),
 *   terisolasi per peran: murid hanya data belajar, guru hanya data kelas.
 * - Provider chain yang sama dengan agent lain (deepseek → groq → gemini,
 *   multi-key, fallback) via streamProviderText.
 * - Guardrails input (PII/profanitas) + rate limit 30/menit (bc-assistant).
 * - Usage tercatat ke AIUsage (fire-and-forget, feature `agent:bc-assistant`).
 * - TIDAK ada pemotongan kredit/quota — chat tetap gratis, konsisten dengan
 *   perilaku legacy /api/ai/chat (bukan alat generasi berkuota).
 *
 * SSE event format: data: { "type": "delta"|"done"|"error", ... }\n\n
 */

import { NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { learningContextOnly, maskNaraHistory, maskNaraText } from "@/src/ai/bc/minimize";
import { checkInput } from "@/src/ai/core/guardrails";
import { checkAgentRateLimit } from "@/src/ai/core/rate-limit";
import { streamProviderText } from "@/src/ai/core/provider";
// Kerahasiaan teknologi AI: event SSE ke klien hanya memuat penyedia/model netral.
import { publicAiMeta } from "@/lib/ai/public-ai-sanitize";
import { naraEstimateUSD, type NaraUsage } from "@/src/ai/core/stream-usage";
import { logUsage } from "@/src/ai/core/usage-logger";
import {
  buildChatHistory,
  buildPersonaPrompt,
  classifyIntent,
  getPersonaForUser,
} from "@/src/ai/bc/personas";
import { buildBcKnowledgeBlock } from "@/src/ai/bc/knowledge";
import { buildContextText, gatherBcContext } from "@/lib/ai-bc/context";

export const maxDuration = 60;

const AI_BC_ERROR = "Maaf, Nara sedang sibuk. Coba lagi sebentar ya.";

function sse(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

interface ChatBody {
  messages?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) {
      return new Response("Unauthorized", { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as ChatBody;
    const history = maskNaraHistory(buildChatHistory(body.messages));
    if (history.length === 0) {
      return new Response(JSON.stringify({ error: "messages is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Peran murni dari sesi — payload klien tidak dipercaya untuk ini.
    // getPersonaForUser (role-safe): MURID→student, GURU→teacher,
    // isFounder→founder, ADMIN→admin, unknown→neutral. getPersonaForRole
    // (legacy) dipertahankan untuk kompatibilitas API/pengujian.
    const persona = getPersonaForUser({ role: user.role, isFounder: user.isFounder });
    const roleKey = persona.key as "student" | "teacher" | "founder" | "admin" | "neutral";

    // Guardrails: catat peringatan, tidak memblokir (konsisten dengan core).
    const lastUserMsg = [...history].reverse().find((m) => m.role === "user");
    if (lastUserMsg) {
      const guard = checkInput(lastUserMsg.content);
      if (!guard.passed) {
        console.warn(`[ai-bc] guardrail violations: ${JSON.stringify(guard.violations)}`);
      }
    }

    // Rate limit (30/menit, premium 2x).
    const rl = await checkAgentRateLimit(req, "bc-assistant", user.isPremium, user.id);
    if (rl) return rl;

    // Konteks best-effort — tidak pernah menggagalkan chat.
    const context = await gatherBcContext(user).catch(() => ({ role: roleKey, items: [] }));
    const contextText = maskNaraText(buildContextText({
      role: context.role,
      items: learningContextOnly(context.items, context.role),
    }));

    const intentMode = classifyIntent(lastUserMsg?.content ?? "");
    // Pengetahuan resmi BC (identitas SSOT + peta produk per peran).
    const knowledgeBlock = buildBcKnowledgeBlock(roleKey);
    // Prompt role-safe + guard fail-loud: murid tidak pernah diberi
    // kapabilitas guru (buildPersonaPrompt menjalankan assertRoleSafePrompt).
    const systemPrompt = buildPersonaPrompt({ role: user.role, isFounder: user.isFounder, contextText, intentMode, knowledgeBlock });

    // AI BC menggunakan DeepSeek sebagai satu-satunya penyedia aktif.
    // Pakai DEEPSEEK_MODEL agar nilai AI_BC_MODEL lama (model Groq) tidak salah terkirim ke DeepSeek.
    const model = process.env.DEEPSEEK_MODEL || "deepseek-flash";
    const encoder = new TextEncoder();
    const startedAt = Date.now();

    let measured: NaraUsage | undefined;
    let usedProvider = "";
    let usedModel = "";
    let streamedText = "";

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const result = await streamProviderText(
            {
              model,
              messages: [{ role: "system", content: systemPrompt }, ...history],
              temperature: 0.6,
              maxTokens: 4096,
              timeoutMs: 60000,
              responseFormat: "text",
            },
            (delta) => {
              streamedText += delta;
              controller.enqueue(encoder.encode(sse({ type: "delta", text: delta })));
            },
            { providerPriority: ["deepseek"] }
          );
          measured = result.usage;
          usedProvider = result.provider;
          usedModel = result.model;
          controller.enqueue(encoder.encode(sse({ type: "done", ...publicAiMeta() })));
          controller.close();
        } catch (e) {
          const message = e instanceof Error ? e.message : "unknown";
          console.error(`[ai-bc] stream failed: ${message}`);
          // Jika Groq sudah mengirim sebagian jawaban, pertahankan teks itu di UI.
          // Jangan mengubahnya menjadi error yang membuat klien membuang seluruh draf.
          if (streamedText.trim()) {
            controller.enqueue(encoder.encode(sse({ type: "delta", text: "\n\n_Jawaban Nara terhenti sebelum selesai. Silakan pilih Tanya ulang._" })));
            controller.enqueue(encoder.encode(sse({ type: "done", ...publicAiMeta() })));
          } else {
            controller.enqueue(encoder.encode(sse({ type: "error", message: AI_BC_ERROR })));
            controller.enqueue(encoder.encode(sse({ type: "done", provider: null, model: null })));
          }
          controller.close();
        } finally {
          const estimate = measured && usedProvider === "deepseek"
            ? naraEstimateUSD(usedModel, measured, startedAt) : null;
          // AIUsage memakai angka wajib. Laporan memperlakukan nol tanpa bukti sebagai data kosong.
          if (estimate === null) console.warn("[NARA] estimasi biaya tidak tersedia");
          void logUsage({
            userId: user.id,
            agentId: "bc-assistant",
            feature: "ai-bc-chat",
            input: {},
            output: null,
            success: !!usedProvider && streamedText.length > 0,
            error: usedProvider ? null : streamedText ? "Streaming terputus" : "empty_response",
            promptTokens: measured?.promptTokens ?? 0,
            completionTokens: measured?.completionTokens ?? 0,
            totalTokens: measured?.totalTokens ?? 0,
            costUSD: estimate ?? 0,
            provider: usedProvider,
            model: usedModel,
            latencyMs: Date.now() - startedAt,
            durationMs: Date.now() - startedAt,
            createdAt: new Date(),
          });
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    console.error(`[ai-bc] error: ${e instanceof Error ? e.message : "unknown"}`);
    return new Response(JSON.stringify({ error: AI_BC_ERROR }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}