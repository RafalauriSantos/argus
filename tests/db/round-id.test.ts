import { describe, expect, it, vi } from "vitest";
import { IngestPipeline } from "../../src/discovery/ingest-pipeline";
import { PostgresStore } from "../../src/storage/postgres-store";
import { createTestDatabase } from "../helpers/pglite-neon";

const database = await createTestDatabase();
vi.mock("../../src/storage/neon", () => ({ getDatabaseClient: () => database.sql }));

describe("rodada que só existe no D1", () => {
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
    roundId: "round-que-nao-existe-no-neon",
  };

  it("enfileira o alerta e não duplica a ocorrência quando a vaga é vista de novo", async () => {
    const pipeline = new IngestPipeline(new PostgresStore("postgres://pglite"));

    const first = await pipeline.processObservation(observation);
    await pipeline.processObservation(observation);

    expect(first.outboxEnqueued).toBe(true);
    const [{ total }] = await database.sql`SELECT COUNT(*)::int AS total FROM haadar.vacancy_occurrences`;
    expect(total).toBe(1);
  });
});
