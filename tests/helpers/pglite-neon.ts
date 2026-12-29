import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

/** Postgres descartável em memória, com o schema real e a mesma interface de template do driver Neon. */
export async function createTestDatabase() {
  const db = new PGlite();
  for (const file of readdirSync("migrations/pg").sort()) {
    await db.exec(readFileSync(`migrations/pg/${file}`, "utf-8"));
  }
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((acc, part, i) => acc + "$" + i + part);
    return (await db.query<any>(text, values)).rows;
  };
  return { db, sql };
}
