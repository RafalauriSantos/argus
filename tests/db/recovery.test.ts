import { beforeEach, describe, expect, it, vi } from "vitest";
import { IngestPipeline } from "../../src/discovery/ingest-pipeline";
import { PostgresStore } from "../../src/storage/postgres-store";
import { createTestDatabase } from "../helpers/pglite-neon";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
vi.mock("../../src/storage/neon", () => ({ getDatabaseClient: () => database.sql }));

const observation = {
  sourceId: "gupy",
  sourceVacancyId: "1",
  canonicalUrl: "https://empresa.gupy.io/jobs/1",
  title: "Desenvolvedor Full Stack Júnior",
  organization: "Empresa",
  location: "Remoto",
  workModel: "remote" as const,
  descriptionSummary: "React, TypeScript e Node.js. Vaga júnior remota.",
  queryId: "q",
  observedAt: "2026-12-29T12:00:00.000Z",
};

describe("recuperação após falha", () => {
  beforeEach(async () => { database = await createTestDatabase(); });

  it("envia na nova tentativa a vaga que foi salva mas não entrou na fila de avisos", async () => {
    const store = new PostgresStore("postgres://pglite");
    const pipeline = new IngestPipeline(store);
    vi.spyOn(store, "enqueueNotification").mockRejectedValueOnce(new Error("falha momentânea"));

    await expect(pipeline.processObservation(observation)).rejects.toThrow("falha momentânea");
    const retry = await pipeline.processObservation(observation);

    expect(retry.outboxEnqueued).toBe(true);
  });

  it("não quebra quando a vaga muda de título no mesmo link", async () => {
    const pipeline = new IngestPipeline(new PostgresStore("postgres://pglite"));
    const first = await pipeline.processObservation(observation);

    const edited = await pipeline.processObservation({ ...observation, title: "Desenvolvedor Full Stack Júnior II" });

    expect(edited.vacancyId).toBe(first.vacancyId);
    expect(edited.outboxEnqueued).toBe(false);
  });

  it("impede no banco duas ocorrências iguais sem rodada", async () => {
    await new IngestPipeline(new PostgresStore("postgres://pglite")).processObservation(observation);

    await expect(database.db.query(
      `INSERT INTO haadar.vacancy_occurrences (vacancy_id, round_id, source_id, source_vacancy_id, query_id, observed_url, observed_at)
       SELECT vacancy_id, round_id, source_id, source_vacancy_id, query_id, observed_url, NOW() FROM haadar.vacancy_occurrences`,
    )).rejects.toThrow();
  });
});
