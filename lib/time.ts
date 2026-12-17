export const TIME_ZONE = "Asia/Seoul";
const KST_OFFSET = "+09:00";

function getParts(date: Date, options: Intl.DateTimeFormatOptions) {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      ...options,
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
}

export function getKstDate(date = new Date()) {
  const parts = getParts(date, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getKstDateTime(date = new Date()) {
  const parts = getParts(date, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${KST_OFFSET}`;
}

export function parseDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) return null;
  const date = new Date(timestamp);
  return date.toISOString().slice(0, 10) === value ? date : null;
}

export function addDays(date: string, days: number) {
  const parsed = parseDateOnly(date);
  if (!parsed || !Number.isInteger(days)) {
    throw new Error("날짜 형식이 올바르지 않습니다.");
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function getWeekStart(date: string) {
  const parsed = parseDateOnly(date);
  if (!parsed) throw new Error("날짜 형식이 올바르지 않습니다.");
  const mondayOffset = (parsed.getUTCDay() + 6) % 7;
  return addDays(date, -mondayOffset);
}

export function getWeekDates(weekStart: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

export function isSupportedMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return false;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  return year >= 1 && year <= 9998 && monthNumber >= 1 && monthNumber <= 12;
}

export function addMonths(month: string, months: number) {
  if (!isSupportedMonth(month) || !Number.isInteger(months)) {
    throw new Error("월 형식이 올바르지 않습니다.");
  }
  const [year, monthNumber] = month.split("-").map(Number);
  const total = year * 12 + monthNumber - 1 + months;
  const result = `${String(Math.floor(total / 12)).padStart(4, "0")}-${String(((total % 12) + 12) % 12 + 1).padStart(2, "0")}`;
  if (!isSupportedMonth(result)) throw new Error("월 형식이 올바르지 않습니다.");
  return result;
}

export function getMonthRange(month: string) {
  if (!isSupportedMonth(month)) {
    throw new Error("월 형식이 올바르지 않습니다.");
  }
  const firstDay = `${month}-01`;
  if (!parseDateOnly(firstDay)) throw new Error("월 형식이 올바르지 않습니다.");
  const [year, monthNumber] = month.split("-").map(Number);
  const nextMonth =
    monthNumber === 12
      ? `${String(year + 1).padStart(4, "0")}-01-01`
      : `${String(year).padStart(4, "0")}-${String(monthNumber + 1).padStart(2, "0")}-01`;
  return {
    firstDay,
    nextMonth,
    startMs: Date.parse(`${firstDay}T00:00:00${KST_OFFSET}`),
    endMs: Date.parse(`${nextMonth}T00:00:00${KST_OFFSET}`),
  };
}

export function getCalendarGridRange(month: string) {
  const { firstDay, nextMonth } = getMonthRange(month);
  const lastDay = addDays(nextMonth, -1);
  return {
    start: addDays(getWeekStart(addDays(firstDay, 1)), -1),
    endExclusive: addDays(getWeekStart(addDays(lastDay, 1)), 6),
  };
}

export function getKstDayName(date: string) {
  const parsed = parseDateOnly(date);
  if (!parsed) throw new Error("날짜 형식이 올바르지 않습니다.");
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "UTC",
    weekday: "short",
  }).format(parsed);
}

export function kstMidnightMs(date: string) {
  if (!parseDateOnly(date)) throw new Error("날짜 형식이 올바르지 않습니다.");
  return Date.parse(`${date}T00:00:00${KST_OFFSET}`);
}

export function kstMidnightString(date: string) {
  if (!parseDateOnly(date)) throw new Error("날짜 형식이 올바르지 않습니다.");
  return `${date}T00:00:00${KST_OFFSET}`;
}
