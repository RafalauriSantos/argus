import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");

  // Testes nunca usam o banco de produção: DATABASE_URL e .dev.vars são ignorados de propósito.
  const dbUrl = process.env.TEST_DATABASE_URL || "";

  return {
    test: {
      projects: [
        {
          plugins: [
            cloudflareTest({
              main: "./src/index.ts",
              miniflare: {
                compatibilityDate: "2026-09-30",
                d1Databases: ["DB"],
                workflows: {
                  ENRICHMENT_WORKFLOW: { name: "haadar-enrichment", className: "EnrichmentWorkflow" },
                },
                bindings: { TEST_MIGRATIONS: migrations, DATABASE_URL: dbUrl },
              },
            }),
          ],
          test: {
            name: "workers",
            include: ["tests/**/*.test.ts"],
            exclude: ["tests/db/**"],
            setupFiles: ["./tests/helpers/apply-migrations.ts"],
          },
        },
        // Postgres em memória (PGlite), que roda em Node e não no runtime do Worker
        { test: { name: "db", include: ["tests/db/**/*.test.ts"], environment: "node" } },
      ],
    },
  };
});
