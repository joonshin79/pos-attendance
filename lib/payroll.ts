import {
  addDays,
  getKstDate,
  getMonthRange,
  getWeekStart,
  kstMidnightMs,
} from "./time.ts";
import { getWorkedMinutesByKstDay } from "./attendance-hours.ts";

export type PayrollEmployee = {
  id: string;
  name: string;
  employment_type: "hourly" | "regular";
  monthly_salary: number | null;
  wage_mode: "fixed" | "minimum";
  hourly_wage: number | null;
  weeklyScheduledHours: number;
  daily_break_minutes: number;
};

export type PayrollRecord = {
  clock_in: string;
  clock_out: string | null;
};

export type AttendanceDayStatus =
  | "absent"
  | "late"
  | "early_leave"
  | "late_early";

export type PayrollAttendanceStatus = {
  work_date: string;
  status: AttendanceDayStatus;
};

export type MinimumWage = {
  effective_from: string;
  amount: number;
};

export type WeeklyHolidayPayWeek = {
  weekStart: string;
  workedMinutes: number;
  scheduledHours: number;
  recognizedHolidayMinutes: number;
  holidayPay: number;
  attendanceStatuses: Array<{
    workDate: string;
    status: AttendanceDayStatus;
  }>;
  eligibility:
    | "eligible"
    | "absent"
    | "scheduled_hours_below_15"
    | "worked_hours_below_15";
};

export type WeeklyHolidayPayResult = {
  label: "참고용 추정치";
  totalAmount: number;
  weeks: WeeklyHolidayPayWeek[];
};

export type PayrollResult = {
  employeeId: string;
  name: string;
  employmentType: "hourly" | "regular";
  workedMinutes: number;
  basePay: number;
  holidayPay: number;
  advanceDeduction: number;
  holidayPayEstimate: WeeklyHolidayPayResult;
  totalPay: number;
  estimatedHolidayWeeks: number;
  confirmedHolidayWeeks: number;
};

export function calculateWeeklyHolidayPay(input: {
  weeklyScheduledHours: number;
  weeks: Array<{
    weekStart: string;
    workedMinutes: number;
    hourlyRate: number;
    attendanceStatuses: Array<{
      workDate: string;
      status: AttendanceDayStatus;
    }>;
  }>;
}): WeeklyHolidayPayResult {
  const weeks = input.weeks.map((week): WeeklyHolidayPayWeek => {
    const hasAbsence = week.attendanceStatuses.some(
      (status) => status.status === "absent",
    );
    const eligibility: WeeklyHolidayPayWeek["eligibility"] = hasAbsence
      ? "absent"
      : input.weeklyScheduledHours < 15
        ? "scheduled_hours_below_15"
        : week.workedMinutes < 15 * 60
          ? "worked_hours_below_15"
          : "eligible";
    const recognizedHolidayMinutes =
      eligibility === "eligible"
        ? Math.min(8 * 60, Math.round(week.workedMinutes * 0.2))
        : 0;
    return {
      weekStart: week.weekStart,
      workedMinutes: week.workedMinutes,
      scheduledHours: input.weeklyScheduledHours,
      recognizedHolidayMinutes,
      holidayPay: Math.round(
        (recognizedHolidayMinutes / 60) * week.hourlyRate,
      ),
      attendanceStatuses: week.attendanceStatuses,
      eligibility,
    };
  });

  return {
    label: "참고용 추정치",
    totalAmount: weeks.reduce((total, week) => total + week.holidayPay, 0),
    weeks,
  };
}

function getMinimumWage(date: string, wages: MinimumWage[]) {
  let low = 0;
  let high = wages.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (wages[middle].effective_from <= date) low = middle + 1;
    else high = middle;
  }
  return low > 0 ? wages[low - 1].amount : 0;
}

function getHourlyRate(employee: PayrollEmployee, date: string, wages: MinimumWage[]) {
  if (employee.wage_mode === "minimum" || employee.hourly_wage === null) {
    return getMinimumWage(date, wages);
  }
  return employee.hourly_wage;
}

export function calculatePayroll(input: {
  employee: PayrollEmployee;
  records: PayrollRecord[];
  attendanceStatuses?: PayrollAttendanceStatus[];
  minimumWages: MinimumWage[];
  month: string;
  now?: Date;
  includeInProgress: boolean;
  advanceDeduction?: number;
}): PayrollResult {
  const {
    employee,
    records,
    attendanceStatuses = [],
    minimumWages,
    month,
    includeInProgress,
  } = input;
  const advanceDeduction = input.advanceDeduction ?? 0;
  const now = input.now ?? new Date();
  const range = getMonthRange(month);
  const today = getKstDate(now);
  const currentWeekStart = getWeekStart(today);
  const firstWeek = getWeekStart(range.firstDay);
  const lastWeek = getWeekStart(addDays(range.nextMonth, -1));
  const wagesByDate = [...minimumWages].sort((left, right) =>
    left.effective_from.localeCompare(right.effective_from),
  );
  const workedMinutesByWeekDate = getWorkedMinutesByKstDay(
    records,
    employee.daily_break_minutes,
    {
      startMs: kstMidnightMs(firstWeek),
      endMs: kstMidnightMs(addDays(lastWeek, 7)),
      now,
      includeInProgress,
    },
  );
  const workedMinutesByDate = new Map(
    [...workedMinutesByWeekDate].filter(
      ([date]) => date >= range.firstDay && date < range.nextMonth,
    ),
  );
  const workedMinutes = [...workedMinutesByDate.values()].reduce(
    (total, minutes) => total + minutes,
    0,
  );
  let basePayRaw =
    employee.employment_type === "regular" ? employee.monthly_salary ?? 0 : 0;
  for (const [date, paidMinutes] of workedMinutesByDate) {
    if (employee.employment_type !== "regular") {
      basePayRaw +=
        (paidMinutes / 60) * getHourlyRate(employee, date, wagesByDate);
    }
  }

  const weeklyData = new Map<
    string,
    {
      minutes: number;
      dates: string[];
      statuses: Array<{ workDate: string; status: AttendanceDayStatus }>;
    }
  >();
  for (const [date, minutes] of workedMinutesByWeekDate) {
    const weekStart = getWeekStart(date);
    const week = weeklyData.get(weekStart) ?? {
      minutes: 0,
      dates: [],
      statuses: [],
    };
    week.minutes += minutes;
    if (minutes > 0) week.dates.push(date);
    weeklyData.set(weekStart, week);
  }
  for (const attendanceStatus of attendanceStatuses) {
    const weekStart = getWeekStart(attendanceStatus.work_date);
    const week = weeklyData.get(weekStart) ?? {
      minutes: 0,
      dates: [],
      statuses: [],
    };
    week.statuses.push({
      workDate: attendanceStatus.work_date,
      status: attendanceStatus.status,
    });
    weeklyData.set(weekStart, week);
  }

  const weeklyInputs: Array<{
    weekStart: string;
    workedMinutes: number;
    hourlyRate: number;
    attendanceStatuses: Array<{
      workDate: string;
      status: AttendanceDayStatus;
    }>;
  }> = [];
  for (
    let weekStart = firstWeek;
    weekStart <= lastWeek;
    weekStart = addDays(weekStart, 7)
  ) {
    const week = weeklyData.get(weekStart) ?? {
      minutes: 0,
      dates: [],
      statuses: [],
    };
    weeklyInputs.push({
      weekStart,
      workedMinutes: week.minutes,
      hourlyRate: getHourlyRate(
        employee,
        week.dates.reduce(
          (latest, date) => (date > latest ? date : latest),
          weekStart,
        ),
        wagesByDate,
      ),
      attendanceStatuses: week.statuses,
    });
  }

  const holidayPayEstimate =
    employee.employment_type === "regular"
      ? { label: "참고용 추정치" as const, totalAmount: 0, weeks: [] }
      : calculateWeeklyHolidayPay({
          weeklyScheduledHours: employee.weeklyScheduledHours,
          weeks: weeklyInputs,
        });
  let estimatedHolidayWeeks = 0;
  let confirmedHolidayWeeks = 0;
  for (const week of holidayPayEstimate.weeks) {
    if (week.eligibility !== "eligible" || week.holidayPay <= 0) continue;
    if (week.weekStart === currentWeekStart) estimatedHolidayWeeks += 1;
    else confirmedHolidayWeeks += 1;
  }

  const basePay = Math.round(basePayRaw);
  const holidayPay = holidayPayEstimate.totalAmount;
  return {
    employeeId: employee.id,
    name: employee.name,
    employmentType: employee.employment_type,
    workedMinutes,
    basePay,
    holidayPay,
    advanceDeduction,
    holidayPayEstimate,
    totalPay: basePay + holidayPay - advanceDeduction,
    estimatedHolidayWeeks,
    confirmedHolidayWeeks,
  };
}
