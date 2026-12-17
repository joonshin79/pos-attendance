import { addDays } from "./time.ts";

export const ATTENDANCE_STATUS_LABELS = {
  absent: "결근",
  late: "지각",
  early_leave: "조퇴",
  late_early: "지각 · 조퇴",
} as const;

export function validateCalendarTimeInputs(clockIn: string, clockOut: string) {
  function to24Hour(value: string) {
    const match = /^(오전|오후) (0[1-9]|1[0-2]):([0-5]\d)$/.exec(value);
    if (!match) return null;
    const hour = Number(match[2]) % 12 + (match[1] === "오후" ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${match[3]}`;
  }
  const parsedClockIn = to24Hour(clockIn);
  if (!parsedClockIn) {
    throw new Error("출근 시각을 시와 분까지 올바르게 입력해 주세요.");
  }
  const parsedClockOut = clockOut ? to24Hour(clockOut) : "";
  if (parsedClockOut === null) {
    throw new Error("퇴근 시각을 비우거나 시와 분까지 올바르게 입력해 주세요.");
  }
  return { clockIn: parsedClockIn, clockOut: parsedClockOut };
}

export function getCalendarAttendanceTimes(
  workDate: string,
  clockIn: string,
  clockOut: string,
  clockOutNextDay: boolean,
) {
  return {
    clockIn: clockIn ? `${workDate}T${clockIn}` : "",
    clockOut: clockOut
      ? `${clockOutNextDay ? addDays(workDate, 1) : workDate}T${clockOut}`
      : null,
  };
}

export function mergeAttendanceStatuses<
  RecordType extends { employee_id: string },
  StatusType extends { employee_id: string; status: string },
>(records: RecordType[], statuses: StatusType[]) {
  const statusByEmployee = new Map(
    statuses
      .filter((status) => status.status !== "absent")
      .map((status) => [status.employee_id, status]),
  );
  const displayedStatusIds = new Set<StatusType>();
  const entries = records.map((record) => {
    const status = statusByEmployee.get(record.employee_id);
    if (status && !displayedStatusIds.has(status)) {
      displayedStatusIds.add(status);
      return { record, status };
    }
    return { record, status: undefined };
  });

  return {
    entries,
    standaloneStatuses: statuses.filter(
      (status) => !displayedStatusIds.has(status),
    ),
  };
}
