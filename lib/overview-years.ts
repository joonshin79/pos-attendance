import type { DatabaseSync } from "node:sqlite";
import { isSupportedMonth } from "./time.ts";

export function getOverviewYears(database: DatabaseSync, today: string) {
  const bounds = database.prepare(`
    SELECT
      (SELECT MIN(clock_in) FROM attendance_records) AS first_clock_in,
      (SELECT MAX(clock_in) FROM attendance_records) AS last_clock_in,
      (SELECT MAX(clock_out) FROM attendance_records) AS last_clock_out,
      (SELECT MIN(work_date) FROM attendance_day_statuses) AS first_status,
      (SELECT MAX(work_date) FROM attendance_day_statuses) AS last_status,
      (SELECT MIN(advance_date) FROM salary_advances) AS first_advance,
      (SELECT MAX(advance_date) FROM salary_advances) AS last_advance
  `).get() as Record<string, string | null>;

  const years = [today, ...Object.values(bounds)]
    .filter((date): date is string => date !== null && isSupportedMonth(date.slice(0, 7)))
    .map((date) => Number(date.slice(0, 4)));
  if (years.length === 0) throw new Error("조회 가능한 연도를 확인하지 못했습니다.");
  const first = Math.min(...years);
  const last = Math.max(...years);
  return Array.from({ length: last - first + 1 }, (_, index) =>
    String(first + index).padStart(4, "0"),
  );
}
