-- Impede ocorrência duplicada quando não há rodada (a UNIQUE original trata dois NULL como diferentes)
CREATE UNIQUE INDEX IF NOT EXISTS vacancy_occurrences_without_round
  ON haadar.vacancy_occurrences (vacancy_id, query_id, source_id)
  WHERE round_id IS NULL;
