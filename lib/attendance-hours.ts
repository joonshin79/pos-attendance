import { addDays, getKstDate, kstMidnightMs } from "./time.ts";

export type AttendanceInterval = {
  clock_in: string;
  clock_out: string | null;
};

export type WorkedMinutesOptions = {
  startMs?: number;
  endMs?: number;
  now?: Date;
  includeInProgress?: boolean;
};

function addMinutesByKstDay(
  totals: Map<string, number>,
  startMs: number,
  endMs: number,
) {
  let cursor = startMs;
  while (cursor < endMs) {
    const day = getKstDate(new Date(cursor));
    const nextDay = kstMidnightMs(addDays(day, 1));
    const segmentEnd = Math.min(endMs, nextDay);
    const minutes = Math.floor((segmentEnd - cursor) / 60000);
    totals.set(day, (totals.get(day) ?? 0) + minutes);
    cursor = segmentEnd;
  }
}

export function getWorkedMinutesByKstDay(
  records: AttendanceInterval[],
  dailyBreakMinutes: number,
  options: WorkedMinutesOptions = {},
) {
  const nowMs = (options.now ?? new Date()).getTime();
  const startLimit = options.startMs ?? Number.NEGATIVE_INFINITY;
  const endLimit = Math.min(options.endMs ?? Number.POSITIVE_INFINITY, nowMs);
  const rawMinutesByDate = new Map<string, number>();

  for (const record of records) {
    if (!record.clock_out && options.includeInProgress === false) continue;
    const clockIn = Date.parse(record.clock_in);
    const clockOut = record.clock_out
      ? Date.parse(record.clock_out)
      : endLimit;
    if (!Number.isFinite(clockIn) || !Number.isFinite(clockOut)) continue;

    const start = Math.max(clockIn, startLimit);
    const end = Math.min(clockOut, endLimit, nowMs);
    if (end > start) {
      addMinutesByKstDay(rawMinutesByDate, start, end);
    }
  }

  const workedMinutesByDate = new Map<string, number>();
  for (const [date, rawMinutes] of rawMinutesByDate) {
    workedMinutesByDate.set(
      date,
      Math.max(0, rawMinutes - dailyBreakMinutes),
    );
  }
  return workedMinutesByDate;
}
