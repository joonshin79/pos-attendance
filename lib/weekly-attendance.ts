import { getWorkedMinutesByKstDay } from "./attendance-hours.ts";
import type { ATTENDANCE_STATUS_LABELS } from "./calendar-display.ts";
import { addDays, getKstDate, getWeekDates, kstMidnightMs } from "./time.ts";

type WeeklyEmployee = {
  id: string;
  name: string;
  daily_break_minutes: number;
  active: number;
};

type WeeklyAttendanceRecord = {
  id: string;
  employee_id: string;
  employee_name: string;
  clock_in: string;
  clock_out: string | null;
};

type WeeklyAttendanceStatus = {
  employee_id: string;
  work_date: string;
  status: keyof typeof ATTENDANCE_STATUS_LABELS;
};

export type RosterResponse = {
  weekStart: string;
  employees: WeeklyEmployee[];
  records: WeeklyAttendanceRecord[];
  attendanceStatuses: WeeklyAttendanceStatus[];
};

export function getWeeklyAttendanceSummary({
  weekStart,
  employees,
  records,
  attendanceStatuses,
  now,
}: RosterResponse & { now: Date }) {
  const recordsByEmployee = new Map<string, WeeklyAttendanceRecord[]>();
  for (const record of records) {
    const employeeRecords = recordsByEmployee.get(record.employee_id) ?? [];
    employeeRecords.push(record);
    recordsByEmployee.set(record.employee_id, employeeRecords);
  }
  const statusesByEmployee = new Map<string, Map<string, WeeklyAttendanceStatus["status"]>>();
  for (const status of attendanceStatuses) {
    const employeeStatuses = statusesByEmployee.get(status.employee_id) ?? new Map();
    employeeStatuses.set(status.work_date, status.status);
    statusesByEmployee.set(status.employee_id, employeeStatuses);
  }

  const weekEnd = addDays(weekStart, 7);
  const startMs = kstMidnightMs(weekStart);
  const endMs = kstMidnightMs(weekEnd);
  const today = getKstDate(now);
  const employeeTotals = employees.map((employee) => {
    const employeeRecords = recordsByEmployee.get(employee.id) ?? [];
    const workedByDate = getWorkedMinutesByKstDay(
      employeeRecords,
      employee.daily_break_minutes,
      { startMs, endMs, now },
    );
    const shiftsByDate = new Map<string, WeeklyAttendanceRecord[]>();
    for (const record of employeeRecords) {
      const date = getKstDate(new Date(record.clock_in));
      if (date < weekStart || date >= weekEnd) continue;
      const shifts = shiftsByDate.get(date) ?? [];
      shifts.push(record);
      shiftsByDate.set(date, shifts);
    }

    return {
      id: employee.id,
      name: employee.name,
      workedByDate,
      shiftsByDate,
      hasOpenShift: employeeRecords.some((record) => !record.clock_out),
      statusesByDate: statusesByEmployee.get(employee.id),
      totalWorkedMinutes: [...workedByDate.values()].reduce(
        (total, minutes) => total + minutes,
        0,
      ),
    };
  });

  return {
    employeeTotals: employeeTotals.map(({ id, name, totalWorkedMinutes }) => ({
      id,
      name,
      totalWorkedMinutes,
    })),
    days: getWeekDates(weekStart).map((date) => {
      const entries = employeeTotals.flatMap((employee) => {
        const workedMinutes = employee.workedByDate.get(date) ?? 0;
        const shifts = employee.shiftsByDate.get(date) ?? [];
        const status = employee.statusesByDate?.get(date);
        if (workedMinutes === 0 && shifts.length === 0 && !status) return [];
        return {
          employeeId: employee.id,
          employeeName: employee.name,
          workedMinutes,
          shifts,
          status,
          inProgress: shifts.some((shift) => !shift.clock_out) ||
            (date === today && employee.hasOpenShift && employee.workedByDate.has(date)),
        };
      });
      return {
        date,
        entries,
        totalWorkedMinutes: entries.reduce((total, entry) => total + entry.workedMinutes, 0),
      };
    }),
  };
}
