import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { parseAttendanceTimes } from "./attendance-validation.ts";
import { addDays, getKstDateTime, kstMidnightString, parseDateOnly } from "./time.ts";
import type { AttendanceDayStatus } from "./payroll.ts";

type NewAttendanceStatus = AttendanceDayStatus | "present";

export class AttendanceCreateError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function createCalendarAttendance(
  database: DatabaseSync,
  input: {
    employeeId: string;
    workDate: string;
    status: NewAttendanceStatus;
    clockIn: string;
    clockOut: string | null;
    expectedAbsentStatusId?: string;
  },
) {
  if (!input.employeeId || !parseDateOnly(input.workDate)) {
    throw new AttendanceCreateError("직원과 날짜를 확인해 주세요.", 400);
  }
  if (
    !["present", "absent", "late", "early_leave", "late_early"].includes(input.status)
  ) {
    throw new AttendanceCreateError("근태 상태를 확인해 주세요.", 400);
  }

  let times: ReturnType<typeof parseAttendanceTimes> | null = null;
  if (input.status !== "absent") {
    try {
      times = parseAttendanceTimes(input.clockIn, input.clockOut);
    } catch (error) {
      throw new AttendanceCreateError(
        error instanceof Error ? error.message : "출퇴근 시각을 확인해 주세요.",
        400,
      );
    }
    if (times.clockIn.slice(0, 10) !== input.workDate) {
      throw new AttendanceCreateError("출근 날짜는 선택한 날짜와 같아야 합니다.", 400);
    }
  } else if (input.clockIn || input.clockOut) {
    throw new AttendanceCreateError("결근에는 출퇴근 시각을 입력할 수 없습니다.", 400);
  }

  const now = getKstDateTime();
  database.exec("BEGIN IMMEDIATE");
  try {
    const employee = database
      .prepare("SELECT id, name FROM employees WHERE id = ?")
      .get(input.employeeId) as { id: string; name: string } | undefined;
    if (!employee) throw new AttendanceCreateError("직원을 찾을 수 없습니다.", 404);

    const existing = database
      .prepare(
        "SELECT id, status FROM attendance_day_statuses WHERE employee_id = ? AND work_date = ?",
      )
      .get(input.employeeId, input.workDate) as
      | { id: string; status: AttendanceDayStatus }
      | undefined;
    if (input.expectedAbsentStatusId) {
      if (existing?.id !== input.expectedAbsentStatusId || existing.status !== "absent") {
        throw new AttendanceCreateError("결근 상태가 변경되었습니다. 새로고침해 주세요.", 409);
      }
    } else if (
      existing &&
      (existing.status === "absent" ||
        (input.status !== "present" && existing.status !== input.status))
    ) {
      throw new AttendanceCreateError(
        "이미 등록된 근태 상태가 있습니다. 기존 상태를 수정해 주세요.",
        409,
      );
    }

    if (!times) {
      const attendance = database
        .prepare(
          `SELECT id FROM attendance_records
           WHERE employee_id = ?
             AND julianday(clock_in) < julianday(?)
             AND (clock_out IS NULL OR julianday(clock_out) > julianday(?))
           LIMIT 1`,
        )
        .get(
          input.employeeId,
          kstMidnightString(addDays(input.workDate, 1)),
          kstMidnightString(input.workDate),
        );
      if (attendance) {
        throw new AttendanceCreateError("출퇴근 기록이 있는 날짜에는 결근을 등록할 수 없습니다.", 409);
      }
    } else {
      const conflictingAbsence = database
        .prepare(
          `SELECT id FROM attendance_day_statuses
           WHERE employee_id = ? AND status = 'absent'
             AND (? IS NULL OR id != ?)
             AND (? IS NULL OR julianday(work_date || 'T00:00:00+09:00') < julianday(?))
             AND julianday(work_date || 'T00:00:00+09:00', '+1 day') > julianday(?)
           LIMIT 1`,
        )
        .get(
          input.employeeId,
          input.expectedAbsentStatusId ?? null,
          input.expectedAbsentStatusId ?? null,
          times.clockOut,
          times.clockOut,
          times.clockIn,
        );
      if (conflictingAbsence) {
        throw new AttendanceCreateError("출퇴근 시간이 등록된 결근 날짜와 겹칩니다.", 409);
      }
      const overlapping = database
        .prepare(
          `SELECT id FROM attendance_records
           WHERE employee_id = ?
             AND (? IS NULL OR julianday(clock_in) < julianday(?))
             AND (clock_out IS NULL OR julianday(clock_out) > julianday(?))
           LIMIT 1`,
        )
        .get(input.employeeId, times.clockOut, times.clockOut, times.clockIn);
      if (overlapping) {
        throw new AttendanceCreateError("기존 출퇴근 기록과 시간이 겹칩니다.", 409);
      }
      if (!times.clockOut && database
        .prepare("SELECT id FROM attendance_records WHERE employee_id = ? AND clock_out IS NULL")
        .get(input.employeeId)) {
        throw new AttendanceCreateError("이 직원에게 이미 진행 중인 출근 기록이 있습니다.", 409);
      }
    }

    if (input.status === "present") {
      if (existing?.status === "absent") {
        database.prepare("DELETE FROM attendance_day_statuses WHERE id = ?").run(existing.id);
      }
    } else if (existing) {
      database.prepare(
        "UPDATE attendance_day_statuses SET status = ?, updated_at = ? WHERE id = ?",
      ).run(input.status, now, existing.id);
    } else {
      database.prepare(
        `INSERT INTO attendance_day_statuses
         (id, employee_id, work_date, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(randomUUID(), input.employeeId, input.workDate, input.status, now, now);
    }

    const attendance = times && {
      id: randomUUID(),
      employeeName: employee.name,
      clockIn: times.clockIn,
      clockOut: times.clockOut,
    };
    if (attendance) {
      database.prepare(
        `INSERT INTO attendance_records
         (id, employee_id, clock_in, clock_out, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        attendance.id,
        input.employeeId,
        attendance.clockIn,
        attendance.clockOut,
        now,
        now,
      );
    }
    database.exec("COMMIT");
    return attendance;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
