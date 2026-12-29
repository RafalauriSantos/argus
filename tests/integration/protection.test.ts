import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../src/index";
import * as neon from "../../src/storage/neon";
import { recordOperationalEvent } from "../../src/storage/d1";
import { formatTelegramAlert } from "../../src/notifications/telegram";
import { formatFriendlyTelegramJobReply } from "../../src/notifications/telegram-friendly";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("proteções", () => {
  it("/health/db não expõe versão nem erro do banco", async () => {
    vi.spyOn(neon, "checkDatabaseHealth").mockResolvedValue({ connected: false, version: "PostgreSQL 17", error: "host secreto.neon.tech" });
    const response = await worker.fetch(new Request("http://x/health/db"), { DATABASE_URL: "postgres://x" }, {} as any);
    const text = await response.text();
    expect(response.status).toBe(503);
    expect(text).not.toContain("secreto");
    expect(text).not.toContain("PostgreSQL 17");
  });

  it("escapa caracteres que quebrariam a mensagem no Telegram", () => {
    const reply = formatFriendlyTelegramJobReply({ status: "ACCEPTED", isNew: true, title: "Dev <Jr> & Cia", organization: "A<B", score: 80, canonicalUrl: "https://x.com/?a=1&b=2" });
    expect(reply).toContain("Dev &lt;Jr&gt; &amp; Cia");
    expect(reply).toContain("A&lt;B");
    expect(reply).toContain('href="https://x.com/?a=1&amp;b=2"');
  });

  it("escapa também o alerta do caminho D1", () => {
    const text = formatTelegramAlert({ title: "Dev <Jr>", organization: "A&B", location: "<x>", url: "https://x.com/?a=1&b=2", stage: "final" });
    expect(text).toContain("Dev &lt;Jr&gt;");
    expect(text).toContain("A&amp;B");
    expect(text).not.toContain("<");
  });

  it("avisa no Telegram quando houve falha ao gravar no banco", async () => {
    await recordOperationalEvent(env.DB, { eventKey: "teste:neon", eventType: "neon_ingest_failed", payload: {} });
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
      sent.push(String(init?.body));
      return Response.json({ ok: true, result: { message_id: 1 } });
    });
    const ctx = createExecutionContext();
    await worker.scheduled(
      { scheduledTime: Date.now(), cron: "", noRetry() {} } as ScheduledController,
      { DB: env.DB, HAADAR_DISCOVERY: { sendBatch: async () => {} } as any, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_DESTINATION: "1" },
      ctx,
    ).catch(() => {});
    await waitOnExecutionContext(ctx);
    expect(sent.join()).toContain("falha no banco");
  });
});
