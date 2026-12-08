import { parseDateOnly } from "./time.ts";

function parseKstDateTime(value: unknown): string;
function parseKstDateTime(value: unknown, optional: true): string | null;
function parseKstDateTime(value: unknown, optional = false): string | null {
  if ((value === null || value === "") && optional) return null;
  if (typeof value !== "string") {
    throw new Error("출근 및 퇴근 시각을 확인해 주세요.");
  }
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (
    !match ||
    !parseDateOnly(match[1]) ||
    Number(match[2]) > 23 ||
    Number(match[3]) > 59
  ) {
    throw new Error("날짜와 시각을 올바르게 입력해 주세요.");
  }
  return `${value}:00+09:00`;
}

export function parseAttendanceTimes(clockIn: unknown, clockOut: unknown) {
  const parsedClockIn = parseKstDateTime(clockIn);
  const parsedClockOut = parseKstDateTime(clockOut, true);
  if (
    parsedClockOut &&
    Date.parse(parsedClockOut) <= Date.parse(parsedClockIn)
  ) {
    throw new Error("퇴근 시각은 출근 시각보다 늦어야 합니다.");
  }
  return { clockIn: parsedClockIn, clockOut: parsedClockOut };
}
