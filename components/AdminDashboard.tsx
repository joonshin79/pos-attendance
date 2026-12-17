"use client";

import { MaterialInput, MaterialSelect } from "@/components/MaterialFields";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";

import {
  addDays,
  addMonths,
  getCalendarGridRange,
  getKstDate,
  getKstDateTime,
  getWeekStart,
} from "@/lib/time";
import { formatCurrency, formatHours, formatKstClock } from "@/lib/format";
import { ATTENDANCE_STATUS_LABELS, getCalendarAttendanceTimes, mergeAttendanceStatuses } from "@/lib/calendar-display";
import { getWeeklyAttendanceSummary, type RosterResponse } from "@/lib/weekly-attendance";
import { WeeklyAttendanceSummary } from "@/components/WeeklyAttendanceSummary";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogOut,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Employee = {
  id: string;
  name: string;
  employment_type: "hourly" | "regular";
  monthly_salary: number | null;
  wage_mode: "fixed" | "minimum";
  hourly_wage: number | null;
  weekly_hours: number;
  daily_break_minutes: number;
  active: number;
};

type AttendanceRecord = {
  id: string;
  employee_id: string;
  employee_name: string;
  clock_in: string;
  clock_out: string | null;
};

type AttendanceEditDraft = {
  id: string;
  employeeName: string;
  workDate: string;
  clockIn: string;
  clockOut: string;
  clockOutDate: string;
};

type AttendanceStatus = {
  id: string;
  employee_id: string;
  employee_name: string;
  work_date: string;
  status: keyof typeof ATTENDANCE_STATUS_LABELS;
};

type AttendanceStatusEdit = {
  id: string;
  employeeId: string;
  employeeName: string;
  workDate: string;
  originalStatus: AttendanceStatus["status"];
  status: AttendanceStatus["status"] | "none" | "present";
  clockIn: string;
  clockOut: string;
  clockOutNextDay: boolean;
};

type NewAttendanceDraft = {
  employeeId: string;
  workDate: string;
  clockIn: string;
  clockOut: string;
  clockOutNextDay: boolean;
};

type Payroll = {
  employeeId: string;
  name: string;
  employmentType: "hourly" | "regular";
  workedMinutes: number;
  basePay: number;
  holidayPay: number;
  advanceDeduction: number;
  holidayPayEstimate: {
    label: "참고용 추정치";
    totalAmount: number;
    weeks: Array<{
      weekStart: string;
      workedMinutes: number;
      scheduledHours: number;
      recognizedHolidayMinutes: number;
      holidayPay: number;
      attendanceStatuses: Array<{
        workDate: string;
        status: AttendanceStatus["status"];
      }>;
      eligibility:
        | "eligible"
        | "absent"
        | "scheduled_hours_below_15"
        | "worked_hours_below_15";
    }>;
  };
  totalPay: number;
  estimatedHolidayWeeks: number;
  confirmedHolidayWeeks: number;
};

type Overview = {
  month: string;
  today: string;
  availableYears: string[];
  employees: Employee[];
  records: AttendanceRecord[];
  attendanceStatuses: AttendanceStatus[];
  advances: Array<{
    id: string;
    employee_id: string;
    employee_name: string;
    advance_date: string;
    amount: number;
    note: string;
  }>;
  payroll: Payroll[];
  minimumWages: Array<{ amount: number; effective_from: string }>;
  currentMinimumWage: number;
};

type EmployeeDraft = {
  name: string;
  employmentType: "hourly" | "regular";
  monthlySalary: string;
  wageMode: "fixed" | "minimum";
  hourlyWage: string;
  weeklyHours: string;
  dailyBreakMinutes: string;
};

const EMPTY_EMPLOYEE: EmployeeDraft = {
  name: "",
  employmentType: "hourly",
  monthlySalary: "",
  wageMode: "minimum",
  hourlyWage: "",
  weeklyHours: "15",
  dailyBreakMinutes: "60",
};

const TABS = [
  { id: "employees", label: "직원 관리", icon: UsersRound },
  { id: "schedule", label: "주간 근태 확인", icon: CalendarDays },
  { id: "calendar", label: "근태 달력", icon: CalendarDays },
  { id: "payroll", label: "급여 · 선지급", icon: Wallet },
  { id: "wages", label: "최저시급", icon: Clock3 },
] as const;

type TabId = (typeof TABS)[number]["id"];

async function readJson<T>(response: Response) {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "요청을 완료하지 못했습니다.");
  return data;
}

function MonthPicker({
  draft,
  years,
  onChange,
  onSubmit,
}: {
  draft: string;
  years: string[];
  onChange: (month: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form className="month-picker" onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}>
      <span className="month-picker-label">조회 월</span>
      <div className="month-picker-control">
        <MaterialSelect
          aria-label="조회 연도"
          onChange={(event) => onChange(`${event.target.value}-${draft.slice(5)}`)}
          value={draft.slice(0, 4)}
        >
          {years.map((year) => <MenuItem key={year} value={year}>{year}년</MenuItem>)}
        </MaterialSelect>
        <MaterialSelect
          aria-label="조회 월"
          onChange={(event) => onChange(`${draft.slice(0, 4)}-${event.target.value}`)}
          value={draft.slice(5)}
        >
          {Array.from({ length: 12 }, (_, index) => {
            const value = String(index + 1).padStart(2, "0");
            return <MenuItem key={value} value={value}>{index + 1}월</MenuItem>;
          })}
        </MaterialSelect>
        <Button className="button button-primary" type="submit">조회</Button>
      </div>
    </form>
  );
}

export function AdminDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("employees");
  const [month, setMonth] = useState(getKstDate().slice(0, 7));
  const [monthDraft, setMonthDraft] = useState(getKstDate().slice(0, 7));
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [today, setToday] = useState(getKstDate());
  const [includeInProgress, setIncludeInProgress] = useState(true);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attendanceEdit, setAttendanceEdit] =
    useState<AttendanceEditDraft | null>(null);
  const [attendanceStatusEdit, setAttendanceStatusEdit] =
    useState<AttendanceStatusEdit | null>(null);
  const [newAttendance, setNewAttendance] =
    useState<NewAttendanceDraft | null>(null);
  const [attendanceSaving, setAttendanceSaving] = useState(false);

  const [draft, setDraft] = useState<EmployeeDraft>(EMPTY_EMPLOYEE);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [weekStart, setWeekStart] = useState(() =>
    getWeekStart(getKstDate()),
  );
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleNow, setScheduleNow] = useState(() => new Date());

  const [minimumAmount, setMinimumAmount] = useState("");
  const [minimumDate, setMinimumDate] = useState(getKstDate());
  const [advanceDraft, setAdvanceDraft] = useState({
    employeeId: "",
    advanceDate: getKstDate(),
    amount: "",
    note: "",
  });
  const overviewRequestId = useRef(0);
  const rosterRequestId = useRef(0);

  const loadOverview = useCallback(async () => {
    const requestId = ++overviewRequestId.current;
    try {
      const query = new URLSearchParams({
        month,
        includeInProgress: String(includeInProgress),
      });
      const response = await fetch(`/api/admin/overview?${query}`, {
        cache: "no-store",
      });
      const data = await readJson<Overview>(response);
      if (requestId !== overviewRequestId.current) return;
      setOverviewError("");
      setOverview(data);
      setToday(data.today);
      setAvailableYears(data.availableYears);
    } catch (error) {
      if (requestId !== overviewRequestId.current) return;
      setOverviewError(error instanceof Error ? error.message : "자료를 불러오지 못했습니다.");
    } finally {
      if (requestId === overviewRequestId.current) setOverviewLoading(false);
    }
  }, [includeInProgress, month]);

  const loadRoster = useCallback(async (showLoading = true) => {
    const requestId = ++rosterRequestId.current;
    if (showLoading) setScheduleLoading(true);
    try {
      const response = await fetch(
        `/api/admin/schedule?weekStart=${encodeURIComponent(weekStart)}`,
        { cache: "no-store" },
      );
      const data = await readJson<RosterResponse>(response);
      if (requestId !== rosterRequestId.current) return;
      setRoster(data);
      setScheduleNow(new Date());
    } catch (error) {
      if (requestId !== rosterRequestId.current) return;
      setRoster(null);
      setFormError(error instanceof Error ? error.message : "근무표를 불러오지 못했습니다.");
    } finally {
      if (requestId === rosterRequestId.current) setScheduleLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    // Fetch completion updates state asynchronously; the lint rule cannot follow this callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    // Fetch completion updates state asynchronously; the lint rule cannot follow this callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoster();
  }, [loadRoster]);

  useEffect(() => {
    if (tab !== "schedule") return;
    const timer = window.setInterval(() => {
      void loadRoster(false);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadRoster, tab]);

  const employees = overview?.employees ?? [];
  const weeklySummary = useMemo(() => {
    if (!roster || roster.weekStart !== weekStart) return { employeeTotals: [], days: [] };
    return getWeeklyAttendanceSummary({ ...roster, weekStart, now: scheduleNow });
  }, [roster, scheduleNow, weekStart]);

  function clearNotice() {
    setMessage("");
    setFormError("");
  }

  function beginEdit(employee: Employee) {
    clearNotice();
    setEditingId(employee.id);
    setDraft({
      name: employee.name,
      employmentType: employee.employment_type,
      monthlySalary:
        employee.monthly_salary === null ? "" : String(employee.monthly_salary),
      wageMode: employee.wage_mode,
      hourlyWage:
        employee.hourly_wage === null ? "" : String(employee.hourly_wage),
      weeklyHours: String(employee.weekly_hours),
      dailyBreakMinutes: String(employee.daily_break_minutes),
    });
    setTab("employees");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(EMPTY_EMPLOYEE);
  }

  async function saveEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    clearNotice();
    const body = {
      ...draft,
      monthlySalary:
        draft.employmentType === "regular" ? Number(draft.monthlySalary) : null,
      hourlyWage:
        draft.employmentType === "hourly" && draft.wageMode === "fixed"
          ? Number(draft.hourlyWage)
          : null,
      weeklyHours: Number(draft.weeklyHours),
      dailyBreakMinutes: Number(draft.dailyBreakMinutes),
    };
    try {
      const response = await fetch(
        editingId
          ? `/api/admin/employees/${encodeURIComponent(editingId)}`
          : "/api/admin/employees",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      await readJson(response);
      setMessage(editingId ? "직원 정보를 수정했습니다." : "직원을 등록했습니다.");
      cancelEdit();
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "직원 정보를 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(employee: Employee) {
    clearNotice();
    try {
      const response = await fetch(
        `/api/admin/employees/${encodeURIComponent(employee.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: employee.name,
            employmentType: employee.employment_type,
            monthlySalary: employee.monthly_salary,
            wageMode: employee.wage_mode,
            hourlyWage: employee.hourly_wage,
            weeklyHours: employee.weekly_hours,
            dailyBreakMinutes: employee.daily_break_minutes,
            active: employee.active !== 1,
          }),
        },
      );
      await readJson(response);
      setMessage(employee.active === 1 ? "직원을 비활성화했습니다." : "직원을 활성화했습니다.");
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "직원 상태를 변경하지 못했습니다.");
    }
  }

  async function saveMinimumWage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    clearNotice();
    try {
      const response = await fetch("/api/admin/minimum-wages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(minimumAmount),
          effectiveFrom: minimumDate,
        }),
      });
      await readJson(response);
      setMessage("최저시급 기준을 저장했습니다.");
      setMinimumAmount("");
      await loadOverview();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "최저시급을 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function saveAttendanceStatus(edit: AttendanceStatusEdit) {
    if (saving) return;
    setSaving(true);
    clearNotice();
    try {
      if (edit.originalStatus === "absent" && edit.status !== "absent" && edit.status !== "none") {
        const response = await fetch("/api/admin/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employeeId: edit.employeeId,
            workDate: edit.workDate,
            status: edit.status,
            ...getCalendarAttendanceTimes(
              edit.workDate,
              edit.clockIn,
              edit.clockOut,
              edit.clockOutNextDay,
            ),
            expectedAbsentStatusId: edit.id,
          }),
        });
        await readJson(response);
        setAttendanceStatusEdit(null);
        setMessage("결근을 출퇴근 기록으로 변경했습니다.");
        await Promise.all([loadOverview(), loadRoster(false)]);
        return;
      }
      const response = await fetch("/api/admin/attendance-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: edit.employeeId,
          workDate: edit.workDate,
          status: edit.status,
        }),
      });
      await readJson(response);
      setAttendanceStatusEdit(null);
      setMessage(
        edit.status === "none"
          ? "근태 상태를 삭제했습니다."
          : "근태 상태를 저장했습니다.",
      );
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "근태 상태를 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function saveSalaryAdvance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    clearNotice();
    try {
      const employeeId =
        advanceDraft.employeeId ||
        employees.find((employee) => employee.active === 1)?.id ||
        "";
      const response = await fetch("/api/admin/salary-advances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...advanceDraft,
          employeeId,
          amount: Number(advanceDraft.amount),
        }),
      });
      await readJson(response);
      setMessage("급여 선지급을 등록했고 해당 월 급여에서 차감했습니다.");
      setAdvanceDraft({ ...advanceDraft, amount: "", note: "" });
      await loadOverview();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "급여 선지급을 등록하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteSalaryAdvance(advanceId: string) {
    if (!window.confirm("이 선지급 기록을 삭제할까요?")) return;
    setSaving(true);
    clearNotice();
    try {
      const response = await fetch(
        `/api/admin/salary-advances/${encodeURIComponent(advanceId)}`,
        { method: "DELETE" },
      );
      await readJson(response);
      setMessage("급여 선지급 기록을 삭제했습니다.");
      await loadOverview();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "선지급 기록을 삭제하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  function showMonth(nextMonth: string) {
    setMonthDraft(nextMonth);
    setOverviewLoading(true);
    if (nextMonth === month) {
      void loadOverview();
    } else {
      overviewRequestId.current += 1;
      setOverview(null);
      setMonth(nextMonth);
    }
  }

  function searchMonth() {
    showMonth(monthDraft);
  }

  function beginAttendanceEdit(record: AttendanceRecord) {
    clearNotice();
    const clockIn = getKstDateTime(new Date(record.clock_in));
    const clockOut = record.clock_out
      ? getKstDateTime(new Date(record.clock_out))
      : "";
    setAttendanceEdit({
      id: record.id,
      employeeName: record.employee_name,
      workDate: clockIn.slice(0, 10),
      clockIn: clockIn.slice(11, 16),
      clockOut: clockOut.slice(11, 16),
      clockOutDate: clockOut ? clockOut.slice(0, 10) : clockIn.slice(0, 10),
    });
  }

  function beginAttendanceStatusEdit(status: AttendanceStatus) {
    clearNotice();
    setAttendanceStatusEdit({
      id: status.id,
      employeeId: status.employee_id,
      employeeName: status.employee_name,
      workDate: status.work_date,
      originalStatus: status.status,
      status: status.status,
      clockIn: "",
      clockOut: "",
      clockOutNextDay: false,
    });
  }

  function beginNewAttendance(date: string) {
    clearNotice();
    setNewAttendance({
      employeeId: employees.find((employee) => employee.active === 1)?.id ?? "",
      workDate: date,
      clockIn: "",
      clockOut: "",
      clockOutNextDay: false,
    });
  }

  async function saveNewAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newAttendance || saving) return;
    setSaving(true);
    clearNotice();
    try {
      const response = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: newAttendance.employeeId,
          workDate: newAttendance.workDate,
          status: "present",
          ...getCalendarAttendanceTimes(
            newAttendance.workDate,
            newAttendance.clockIn,
            newAttendance.clockOut,
            newAttendance.clockOutNextDay,
          ),
        }),
      });
      await readJson(response);
      setNewAttendance(null);
      setMessage("근태 기록을 등록했습니다.");
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "근태 기록을 등록하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function saveAttendanceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attendanceEdit || attendanceSaving) return;
    setAttendanceSaving(true);
    clearNotice();
    try {
      const response = await fetch(
        `/api/admin/attendance/${encodeURIComponent(attendanceEdit.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clockIn: `${attendanceEdit.workDate}T${attendanceEdit.clockIn}`,
            clockOut: attendanceEdit.clockOut
              ? `${attendanceEdit.clockOutDate}T${attendanceEdit.clockOut}`
              : null,
          }),
        },
      );
      await readJson(response);
      setAttendanceEdit(null);
      setMessage("근태 시각을 수정했습니다.");
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "근태 시각을 수정하지 못했습니다.");
    } finally {
      setAttendanceSaving(false);
    }
  }

  async function deleteAttendance() {
    if (!attendanceEdit || attendanceSaving) return;
    if (!window.confirm("이 출퇴근 기록을 삭제할까요? 근태 상태는 유지됩니다.")) return;
    setAttendanceSaving(true);
    clearNotice();
    try {
      const response = await fetch(
        `/api/admin/attendance/${encodeURIComponent(attendanceEdit.id)}`,
        { method: "DELETE" },
      );
      await readJson(response);
      setAttendanceEdit(null);
      setMessage("출퇴근 기록을 삭제했습니다.");
      await Promise.all([loadOverview(), loadRoster(false)]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "출퇴근 기록을 삭제하지 못했습니다.");
    } finally {
      setAttendanceSaving(false);
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error("로그아웃하지 못했습니다.");
      router.replace("/");
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "로그아웃하지 못했습니다.");
    }
  }

  const calendarDays = useMemo(() => {
    if (!overview) return [];
    const { start, endExclusive } = getCalendarGridRange(month);
    const cells: string[] = [];
    for (let date = start; date < endExclusive; date = addDays(date, 1)) {
      cells.push(date);
    }
    const recordsByDate = new Map<string, AttendanceRecord[]>();
    const statusesByDate = new Map<string, Overview["attendanceStatuses"]>();
    for (const record of overview.records) {
      const date = getKstDate(new Date(record.clock_in));
      const records = recordsByDate.get(date) ?? [];
      records.push(record);
      recordsByDate.set(date, records);
    }
    for (const status of overview.attendanceStatuses) {
      const entries = statusesByDate.get(status.work_date) ?? [];
      entries.push(status);
      statusesByDate.set(status.work_date, entries);
    }
    return cells.map((date) => ({
      date,
      inMonth: date.startsWith(month),
      ...mergeAttendanceStatuses(
        recordsByDate.get(date) ?? [],
        statusesByDate.get(date) ?? [],
      ),
    }));
  }, [month, overview]);

  const payrollTotals = overview?.payroll.reduce(
    (totals, item) => ({
      base: totals.base + item.basePay,
      holiday: totals.holiday + item.holidayPay,
      advances: totals.advances + item.advanceDeduction,
      total: totals.total + item.totalPay,
    }),
    { base: 0, holiday: 0, advances: 0, total: 0 },
  ) ?? { base: 0, holiday: 0, advances: 0, total: 0 };

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div className="brand-lockup">
          <span className="brand-mark"><Clock3 size={23} /></span>
          <div>
            <strong>근태관리</strong>
            <span>관리자</span>
          </div>
        </div>
        <div className="admin-header-actions">
          <Button
            className="button button-secondary header-pos-link"
            onClick={() => router.push("/")}
            type="button"
          >
            메인 대시보드
          </Button>
          <Button className="icon-button logout-button" onClick={logout} title="로그아웃" type="button">
            <LogOut size={19} />
            <span>로그아웃</span>
          </Button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="eyebrow">STORE MANAGEMENT</p>
          <h1>관리자</h1>
          <nav aria-label="관리 메뉴" className="admin-nav">
            {TABS.map(({ id, label, icon: Icon }) => (
              <Button
                aria-current={tab === id ? "page" : undefined}
                className={`admin-nav-item ${tab === id ? "active" : ""}`}
                key={id}
                onClick={() => {
                  clearNotice();
                  setTab(id);
                }}
                type="button"
              >
                <Icon size={20} />
                {label}
              </Button>
            ))}
          </nav>
          <div className="sidebar-current-wage">
            <span>현재 최저시급</span>
            <strong>{formatCurrency(overview?.currentMinimumWage ?? 10320)}</strong>
          </div>
        </aside>

        <section className="admin-main">
          <div className="admin-main-heading">
            <div>
              <p className="eyebrow">POS ATTENDANCE</p>
              <h2>{TABS.find((item) => item.id === tab)?.label}</h2>
            </div>
            <span className="timezone-badge">한국 표준시 · KST</span>
          </div>

          {message && <div className="notice notice-success" role="status">{message}</div>}
          {formError && <div className="notice notice-error" role="alert">{formError}</div>}
          {overviewError && <div className="notice notice-error" role="alert">{overviewError}</div>}

          {tab === "employees" && (
            <div className="admin-section-grid">
              <Paper component="section" elevation={0} className="panel employee-form-panel">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">{editingId ? "EDIT STAFF" : "ADD STAFF"}</p>
                    <h3>{editingId ? "직원 정보 수정" : "직원 등록"}</h3>
                  </div>
                </div>
                <form className="admin-form" onSubmit={saveEmployee}>
                  <label>
                    이름
                    <MaterialInput
                      maxLength={60}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                      placeholder="직원 이름"
                      required
                      value={draft.name}
                    />
                  </label>
                  <label>
                    고용 형태
                    <MaterialSelect
                      aria-label="고용 형태"
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          employmentType:
                            event.target.value as EmployeeDraft["employmentType"],
                        })
                      }
                      value={draft.employmentType}
                    >
                      <MenuItem value="hourly">시급제</MenuItem>
                      <MenuItem value="regular">정규직 (월급제)</MenuItem>
                    </MaterialSelect>
                  </label>
                  {draft.employmentType === "regular" ? (
                    <>
                      <label>
                        월급 (포괄임금, 원)
                        <MaterialInput
                          min="1"
                          onChange={(event) =>
                            setDraft({ ...draft, monthlySalary: event.target.value })
                          }
                          required
                          step="1"
                          type="number"
                          value={draft.monthlySalary}
                        />
                      </label>
                      <p className="form-hint">
                        입력한 월급을 월 급여로 적용하며 주휴수당을 별도로 더하지 않습니다.
                      </p>
                    </>
                  ) : (
                    <>
                      <label>
                        시급 유형
                        <MaterialSelect
                          aria-label="시급 유형"
                          onChange={(event) =>
                            setDraft({
                              ...draft,
                              wageMode: event.target.value as EmployeeDraft["wageMode"],
                              hourlyWage:
                                event.target.value === "minimum"
                                  ? ""
                                  : draft.hourlyWage,
                            })
                          }
                          value={draft.wageMode}
                        >
                          <MenuItem value="minimum">최저시급 연동</MenuItem>
                          <MenuItem value="fixed">고정 시급</MenuItem>
                        </MaterialSelect>
                      </label>
                      {draft.wageMode === "fixed" && (
                        <label>
                          계약 시급 (원)
                          <MaterialInput
                            min="1"
                            onChange={(event) =>
                              setDraft({ ...draft, hourlyWage: event.target.value })
                            }
                            required
                            step="1"
                            type="number"
                            value={draft.hourlyWage}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <div className="form-two-columns">
                    <label>
                      주 소정근로시간
                      <span className="input-suffix">
                        <MaterialInput
                          max="80"
                          min="0"
                          onChange={(event) =>
                            setDraft({ ...draft, weeklyHours: event.target.value })
                          }
                          required
                          step="0.25"
                          type="number"
                          value={draft.weeklyHours}
                        />
                        시간
                      </span>
                    </label>
                    <label>
                      일 휴게시간
                      <span className="input-suffix">
                        <MaterialInput
                          max="600"
                          min="0"
                          onChange={(event) =>
                            setDraft({
                              ...draft,
                              dailyBreakMinutes: event.target.value,
                            })
                          }
                          required
                          step="1"
                          type="number"
                          value={draft.dailyBreakMinutes}
                        />
                        분
                      </span>
                    </label>
                  </div>
                  <p className="form-hint">
                    휴게시간은 출퇴근 총 시간에서 근무일별로 한 번 차감합니다.
                  </p>
                  <div className="form-actions">
                    {editingId && (
                      <Button
                        className="button button-secondary"
                        onClick={cancelEdit}
                        type="button"
                      >
                        취소
                      </Button>
                    )}
                    <Button className="button button-primary" disabled={saving} type="submit">
                      {saving ? "저장 중…" : editingId ? "수정 저장" : "직원 등록"}
                    </Button>
                  </div>
                </form>
              </Paper>

              <Paper component="section" elevation={0} className="panel employee-list-panel">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">STAFF DIRECTORY</p>
                    <h3>직원 목록 <span className="heading-count">{employees.length}</span></h3>
                  </div>
                </div>
                {overviewLoading && !overview ? (
                  <p className="muted-copy">불러오는 중…</p>
                ) : employees.length === 0 ? (
                  <p className="empty-copy">등록된 직원이 없습니다.</p>
                ) : (
                  <div className="employee-admin-list">
                    {employees.map((employee) => (
                      <article
                        className={`employee-admin-row ${employee.active !== 1 ? "is-inactive" : ""}`}
                        key={employee.id}
                      >
                        <div className="employee-admin-avatar">{employee.name.slice(0, 1)}</div>
                        <div className="employee-admin-copy">
                          <strong>{employee.name}</strong>
                          <span>
                            {employee.employment_type === "regular"
                              ? `정규직 · 월급 ${formatCurrency(employee.monthly_salary ?? 0)}`
                              : employee.wage_mode === "minimum"
                                ? "시급제 · 최저시급 연동"
                                : `시급제 · ${formatCurrency(employee.hourly_wage ?? 0)} / 시간`}
                            {" · "}주 {employee.weekly_hours}시간
                            {" · "}휴게 {employee.daily_break_minutes}분
                          </span>
                        </div>
                        <span className={`active-tag ${employee.active === 1 ? "" : "inactive-tag"}`}>
                          {employee.active === 1 ? "활성" : "비활성"}
                        </span>
                        <Button
                          className="small-action"
                          onClick={() => beginEdit(employee)}
                          type="button"
                        >
                          수정
                        </Button>
                        <Button
                          className="small-action"
                          onClick={() => void toggleActive(employee)}
                          type="button"
                        >
                          {employee.active === 1 ? "비활성화" : "활성화"}
                        </Button>
                      </article>
                    ))}
                  </div>
                )}
              </Paper>
            </div>
          )}

          {tab === "schedule" && (
            <Paper component="section" elevation={0} className="panel schedule-panel">
              <div className="schedule-toolbar">
                <div>
                  <p className="eyebrow">WEEKLY ATTENDANCE</p>
                  <h3>
                    주간 근태 확인
                  </h3>
                  <p className="form-hint">
                    {weekStart} — {addDays(weekStart, 6)}
                  </p>
                </div>
                <div className="week-controls">
                  <Button
                    aria-label="이전 주"
                    className="icon-button week-arrow"
                    onClick={() => {
                      rosterRequestId.current += 1;
                      setScheduleLoading(true);
                      setWeekStart(addDays(weekStart, -7));
                    }}
                    type="button"
                  >
                    <ChevronLeft size={22} />
                  </Button>
                  <Button
                    className="icon-button week-today"
                    onClick={() => {
                      const currentWeek = getWeekStart(getKstDate());
                      if (currentWeek === weekStart) {
                        void loadRoster();
                      } else {
                        rosterRequestId.current += 1;
                        setScheduleLoading(true);
                        setWeekStart(currentWeek);
                      }
                    }}
                    type="button"
                  >
                    이번 주
                  </Button>
                  <Button
                    aria-label="다음 주"
                    className="icon-button week-arrow"
                    onClick={() => {
                      rosterRequestId.current += 1;
                      setScheduleLoading(true);
                      setWeekStart(addDays(weekStart, 7));
                    }}
                    type="button"
                  >
                    <ChevronRight size={22} />
                  </Button>
                </div>
              </div>
              {scheduleLoading ? (
                <p className="empty-copy">근태 기록을 불러오는 중…</p>
              ) : !roster || roster.employees.length === 0 ? (
                <p className="empty-copy">등록된 직원이 없습니다.</p>
              ) : (
                <WeeklyAttendanceSummary summary={weeklySummary} />
              )}
            </Paper>
          )}

          {tab === "payroll" && (
            <div className="payroll-view">
              <Paper component="section" elevation={0} className="panel payroll-panel">
                <div className="payroll-toolbar">
                  <div>
                    <p className="eyebrow">MONTH-TO-DATE</p>
                    <h3>월간 근태 · 급여 예상</h3>
                    <p className="form-hint">
                      {month}월 1일 — {today} · KST
                    </p>
                  </div>
                  <MonthPicker
                    draft={monthDraft}
                    onChange={setMonthDraft}
                    onSubmit={searchMonth}
                    years={[...new Set([...availableYears, monthDraft.slice(0, 4)])].sort()}
                  />
                </div>
                <label className="toggle-row">
                  <Checkbox
                    checked={includeInProgress}
                    onChange={(event) => setIncludeInProgress(event.target.checked)}
                  />
                  <span>진행 중 근무 포함</span>
                  <small>체크 해제 시 퇴근 처리된 기록만 계산합니다.</small>
                </label>
                {!overviewLoading && overview && <div className="payroll-summary">
                  <div><span>기본급 · 월급</span><strong>{formatCurrency(payrollTotals.base)}</strong></div>
                  <div><span>주휴수당</span><strong>{formatCurrency(payrollTotals.holiday)}</strong></div>
                  <div><span>가불 차감</span><strong>−{formatCurrency(payrollTotals.advances)}</strong></div>
                  <div className="payroll-total"><span>예상 실지급액</span><strong>{formatCurrency(payrollTotals.total)}</strong></div>
                </div>}
                {overviewLoading ? (
                  <p className="empty-copy">급여 자료를 계산하는 중…</p>
                ) : (
                  <div className="table-scroll">
                    <table className="payroll-table">
                      <thead>
                        <tr>
                          <th>직원</th>
                          <th>누적 근무</th>
                          <th>기본급 · 월급</th>
                          <th>주휴수당</th>
                          <th>주휴 판정</th>
                          <th>가불 차감</th>
                          <th>예상 실지급액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview?.payroll.map((item) => (
                          <tr key={item.employeeId}>
                            <td><strong>{item.name}</strong></td>
                            <td>{formatHours(item.workedMinutes)}</td>
                            <td>{formatCurrency(item.basePay)}</td>
                            <td>
                              <div className="holiday-pay-cell">
                              {item.employmentType === "regular"
                                ? "월급 포함"
                                : formatCurrency(item.holidayPay)}
                              {item.employmentType === "hourly" && (
                                <details className="weekly-pay-details">
                                  <summary>{item.holidayPayEstimate.label} · 주별 상세</summary>
                                  {item.holidayPayEstimate.weeks.map((week) => (
                                    <div className="weekly-pay-row" key={week.weekStart}>
                                      <strong>{week.weekStart}</strong>
                                      <span>실근무 {formatHours(week.workedMinutes)}</span>
                                      <span>주휴 인정 {formatHours(week.recognizedHolidayMinutes)}</span>
                                      <span>주휴 {formatCurrency(week.holidayPay)}</span>
                                      <span>
                                        {week.eligibility === "eligible"
                                          ? "대상"
                                          : week.eligibility === "absent"
                                            ? "결근으로 제외"
                                            : week.eligibility === "scheduled_hours_below_15"
                                              ? "소정근로 15시간 미만"
                                              : "실근무 15시간 미만"}
                                      </span>
                                      {week.attendanceStatuses.length > 0 && (
                                        <span className="weekly-status-list">
                                          {week.attendanceStatuses
                                            .map(
                                              (status) =>
                                                `${status.workDate.slice(5)} ${ATTENDANCE_STATUS_LABELS[status.status]}`,
                                            )
                                            .join(" · ")}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </details>
                              )}
                              </div>
                            </td>
                            <td>
                              <span className="holiday-count">
                                {item.employmentType === "regular"
                                  ? "월급제"
                                  : `확정 ${item.confirmedHolidayWeeks}주${
                                      item.estimatedHolidayWeeks > 0
                                        ? ` · 예상 ${item.estimatedHolidayWeeks}주`
                                        : ""
                                    }`}
                              </span>
                            </td>
                            <td>{formatCurrency(item.advanceDeduction)}</td>
                            <td className="amount-strong">{formatCurrency(item.totalPay)}</td>
                          </tr>
                        ))}
                        {overview?.payroll.length === 0 && (
                          <tr><td className="table-empty" colSpan={7}>활성 직원이 없습니다.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="payroll-notes">
                  <p>주휴수당은 참고용 추정치입니다. 주 소정근로시간과 휴게시간 제외 실제 근무시간이 각각 15시간 이상이고, 해당 주 결근이 없을 때 실제 근무시간의 20%(최대 8시간)를 계산합니다.</p>
                  <p>진행 중인 이번 주는 현재 기록 기준 예상액이며, 실제 급여 확정 전 확인해 주세요.</p>
                  <p>결근은 해당 주 주휴수당을 제외하며, 지각·조퇴는 별도 상태로 표시하고 결근으로 처리하지 않습니다. 정규직은 입력한 월급 전액을 기준으로 표시합니다.</p>
                  <p>가불 등록액은 조회 월 급여에서 차감합니다. 연장·야간수당은 항목별로 분리 계산하지 않습니다.</p>
                </div>
              </Paper>
            </div>
          )}

          {tab === "calendar" && (
            <div className="payroll-view">
              <Paper component="section" elevation={0} className="panel calendar-panel">
                <div className="calendar-heading">
                  <div>
                    <p className="eyebrow">ATTENDANCE CALENDAR</p>
                    <h3>{month} 근태 달력</h3>
                    <p className="form-hint">
                      날짜의 추가 버튼으로 근태를 등록하고,<br />
                      출퇴근 또는 상태를 눌러 수정할 수 있습니다.<br />
                    </p>
                  </div>
                  <div className="calendar-month-controls" role="group" aria-label="달력 월 이동">
                    <Button
                      aria-label="이전 달"
                      className="icon-button calendar-month-arrow"
                      disabled={month === "0001-01"}
                      onClick={() => showMonth(addMonths(month, -1))}
                      type="button"
                    >
                      <ChevronLeft size={22} />
                    </Button>
                    <MaterialSelect
                      aria-label="달력 연도"
                      onChange={(event) => showMonth(`${event.target.value}-${month.slice(5)}`)}
                      value={month.slice(0, 4)}
                    >
                      {[...new Set([
                        ...availableYears,
                        ...Array.from({ length: 11 }, (_, index) => Number(month.slice(0, 4)) + index - 5)
                          .filter((year) => year >= 1 && year <= 9998)
                          .map((year) => String(year).padStart(4, "0")),
                      ])].sort().map((year) => (
                        <MenuItem key={year} value={year}>{year}년</MenuItem>
                      ))}
                    </MaterialSelect>
                    <MaterialSelect
                      aria-label="달력 월"
                      onChange={(event) => showMonth(`${month.slice(0, 4)}-${event.target.value}`)}
                      value={month.slice(5)}
                    >
                      {Array.from({ length: 12 }, (_, index) => {
                        const value = String(index + 1).padStart(2, "0");
                        return <MenuItem key={value} value={value}>{index + 1}월</MenuItem>;
                      })}
                    </MaterialSelect>
                    <Button
                      aria-label="다음 달"
                      className="icon-button calendar-month-arrow"
                      disabled={month === "9998-12"}
                      onClick={() => showMonth(addMonths(month, 1))}
                      type="button"
                    >
                      <ChevronRight size={22} />
                    </Button>
                  </div>
                </div>
                <div className="calendar-grid calendar-weekdays">
                  {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                    <div key={day}>{day}</div>
                  ))}
                </div>
                <div className="calendar-grid calendar-cells">
                  {calendarDays.map((day) => (
                    <article
                      aria-label={`${day.date} 근태 등록`}
                      className={`calendar-cell ${day.inMonth ? "" : "calendar-outside"} ${day.date === today ? "calendar-today" : ""}`}
                      key={day.date}
                    >
                      <div className="calendar-cell-header">
                        <strong>{Number(day.date.slice(-2))}</strong>
                      </div>
                      <div className="calendar-cell-events">
                        {day.entries.map(({ record, status }) => (
                          <div className="calendar-entry" key={record.id}>
                            <Button
                              aria-label={`${record.employee_name} 출퇴근 시각 수정`}
                              className={`calendar-event calendar-event-button ${record.clock_out ? "event-attendance" : "event-open"}`}
                              onClick={() => beginAttendanceEdit(record)}
                              title={`${formatKstClock(record.clock_in)} 출근${record.clock_out ? ` · ${formatKstClock(record.clock_out)} 퇴근` : " · 근무 중"} · 눌러서 수정`}
                              type="button"
                            >
                              {record.employee_name} {record.clock_out ? "출근" : "근무"}
                            </Button>
                            {status && (
                              <Button
                                aria-label={`${status.employee_name} ${ATTENDANCE_STATUS_LABELS[status.status]} 상태 수정`}
                                className={`calendar-event calendar-event-button calendar-status-button calendar-status-${status.status}`}
                                onClick={() => beginAttendanceStatusEdit(status)}
                                title={`${status.employee_name} ${ATTENDANCE_STATUS_LABELS[status.status]} · 눌러서 수정`}
                                type="button"
                              >
                                {ATTENDANCE_STATUS_LABELS[status.status]}
                              </Button>
                            )}
                          </div>
                        ))}
                        {day.standaloneStatuses.map((status) => (
                          <Button
                            aria-label={`${status.employee_name} ${ATTENDANCE_STATUS_LABELS[status.status]} 상태 수정`}
                            className={`calendar-event calendar-event-button calendar-status-${status.status}`}
                            key={status.id}
                            onClick={() => beginAttendanceStatusEdit(status)}
                            title={`${status.employee_name} ${ATTENDANCE_STATUS_LABELS[status.status]} · 눌러서 수정`}
                            type="button"
                          >
                            {status.employee_name} {ATTENDANCE_STATUS_LABELS[status.status]}
                          </Button>
                        ))}
                      </div>
                      <Button
                        aria-label={`${day.date} 근태 추가`}
                        className="calendar-add"
                        onClick={() => beginNewAttendance(day.date)}
                        type="button"
                      >
                        추가
                      </Button>
                    </article>
                  ))}
                </div>
              </Paper>
            </div>
          )}

          {tab === "payroll" && (
            <Paper component="section" elevation={0} className="panel advance-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">SALARY ADVANCE</p>
                  <h3>급여 선지급 (가불) 등록</h3>
                  <p className="form-hint">
                    등록한 지급일이 속한 달의 급여 계산에서 해당 금액을 차감합니다.
                  </p>
                </div>
              </div>
              <form className="advance-form" onSubmit={saveSalaryAdvance}>
                <label>
                  직원
                  <MaterialSelect
                    aria-label="직원"
                    onChange={(event) =>
                      setAdvanceDraft({ ...advanceDraft, employeeId: event.target.value })
                    }
                    required
                    value={
                      advanceDraft.employeeId ||
                      employees.find((employee) => employee.active === 1)?.id ||
                      ""
                    }
                  >
                    {employees
                      .filter((employee) => employee.active === 1)
                      .map((employee) => (
                        <MenuItem key={employee.id} value={employee.id}>
                          {employee.name}
                        </MenuItem>
                      ))}
                  </MaterialSelect>
                </label>
                <label>
                  지급일
                  <MaterialInput
                    onChange={(event) =>
                      setAdvanceDraft({ ...advanceDraft, advanceDate: event.target.value })
                    }
                    required
                    type="date"
                    value={advanceDraft.advanceDate}
                  />
                </label>
                <label>
                  금액 (원)
                  <MaterialInput
                    min="1"
                    onChange={(event) =>
                      setAdvanceDraft({ ...advanceDraft, amount: event.target.value })
                    }
                    required
                    step="1"
                    type="number"
                    value={advanceDraft.amount}
                  />
                </label>
                <label>
                  메모
                  <MaterialInput
                    maxLength={200}
                    onChange={(event) =>
                      setAdvanceDraft({ ...advanceDraft, note: event.target.value })
                    }
                    value={advanceDraft.note}
                  />
                </label>
                <Button
                  className="button button-primary"
                  disabled={saving || employees.every((employee) => employee.active !== 1)}
                  type="submit"
                >
                  가불 등록
                </Button>
              </form>
              {employees.every((employee) => employee.active !== 1) && (
                <p className="empty-copy">가불을 등록할 활성 직원이 없습니다.</p>
              )}
              <div className="advance-list-heading">
                <h4>{month} 선지급 내역</h4>
                <strong>
                  {formatCurrency(
                    overview?.advances.reduce((total, advance) => total + advance.amount, 0) ?? 0,
                  )}
                </strong>
              </div>
              <div className="table-scroll">
                <table className="advance-table">
                  <thead>
                    <tr>
                      <th>지급일</th>
                      <th>직원</th>
                      <th>금액</th>
                      <th>메모</th>
                      <th>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview?.advances.map((advance) => (
                      <tr key={advance.id}>
                        <td>{advance.advance_date}</td>
                        <td>{advance.employee_name}</td>
                        <td>{formatCurrency(advance.amount)}</td>
                        <td>{advance.note || "—"}</td>
                        <td>
                          <Button
                            className="small-action"
                            disabled={saving}
                            onClick={() => void deleteSalaryAdvance(advance.id)}
                            type="button"
                          >
                            삭제
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {overview?.advances.length === 0 && (
                      <tr><td className="table-empty" colSpan={5}>선지급 내역이 없습니다.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Paper>
          )}

          {tab === "wages" && (
            <Paper component="section" elevation={0} className="panel wage-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">MINIMUM WAGE HISTORY</p>
                  <h3>최저시급 기준 관리</h3>
                  <p className="form-hint">
                    적용 기준일에 따라 해당 날짜의 근무 기록 급여에 적용됩니다.
                  </p>
                </div>
              </div>
              <form className="wage-form" onSubmit={saveMinimumWage}>
                <label>
                  최저시급 (원)
                  <MaterialInput
                    min="1"
                    onChange={(event) => setMinimumAmount(event.target.value)}
                    required
                    step="1"
                    type="number"
                    value={minimumAmount}
                  />
                </label>
                <label>
                  적용 기준일
                  <MaterialInput
                    onChange={(event) => setMinimumDate(event.target.value)}
                    required
                    type="date"
                    value={minimumDate}
                  />
                </label>
                <Button className="button button-primary" disabled={saving} type="submit">
                  {saving ? "저장 중…" : "기준 저장"}
                </Button>
              </form>
              <div className="wage-history">
                {(overview?.minimumWages ?? [])
                  .slice()
                  .sort((left, right) =>
                    right.effective_from.localeCompare(left.effective_from),
                  )
                  .map((item) => (
                    <div className="wage-history-row" key={item.effective_from}>
                      <span>{item.effective_from}부터</span>
                      <strong>{formatCurrency(item.amount)} / 시간</strong>
                      {item.effective_from === today.slice(0, 4) + "-01-01" && (
                        <span className="wage-default-tag">연도 기본값</span>
                      )}
                    </div>
                  ))}
              </div>
            </Paper>
          )}
        </section>
      </div>
      {attendanceEdit && (
        <Dialog
          aria-labelledby="attendance-edit-title"
          onClose={() => {
            if (!attendanceSaving) setAttendanceEdit(null);
          }}
          open
        >
          <form className="punch-modal attendance-edit-modal" onSubmit={saveAttendanceEdit}>
            <Button
              aria-label="닫기"
              className="modal-close"
              disabled={attendanceSaving}
              onClick={() => setAttendanceEdit(null)}
              type="button"
            >
              <X size={21} />
            </Button>
            <div className="modal-icon modal-icon-in"><Clock3 size={25} /></div>
            <p className="eyebrow">EDIT ATTENDANCE</p>
            <h2 id="attendance-edit-title">{attendanceEdit.employeeName} 근태 수정</h2>
            <p>{attendanceEdit.workDate} · 한국 표준시</p>
            <div className="attendance-edit-fields">
              <label>
                출근 시각
                <MaterialInput
                  onChange={(event) =>
                    setAttendanceEdit({ ...attendanceEdit, clockIn: event.target.value })
                  }
                  required
                  step="60"
                  type="time"
                  value={attendanceEdit.clockIn}
                />
              </label>
              <label>
                퇴근 시각
                <MaterialInput
                  onChange={(event) =>
                    setAttendanceEdit({ ...attendanceEdit, clockOut: event.target.value })
                  }
                  step="60"
                  type="time"
                  value={attendanceEdit.clockOut}
                />
              </label>
              {attendanceEdit.clockOut && (
                attendanceEdit.clockOutDate !== attendanceEdit.workDate &&
                attendanceEdit.clockOutDate !== addDays(attendanceEdit.workDate, 1)
                  ? <p className="form-hint">기존 퇴근 날짜 {attendanceEdit.clockOutDate}를 유지합니다.</p>
                  : (
                    <label className="attendance-next-day">
                      <Checkbox
                        checked={attendanceEdit.clockOutDate !== attendanceEdit.workDate}
                        onChange={(event) =>
                          setAttendanceEdit({
                            ...attendanceEdit,
                            clockOutDate: event.target.checked
                              ? addDays(attendanceEdit.workDate, 1)
                              : attendanceEdit.workDate,
                          })
                        }
                      />
                      퇴근은 다음 날
                    </label>
                  )
              )}
            </div>
            <p className="form-hint">퇴근 시각을 비우면 근무 중 기록으로 저장합니다.</p>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="modal-actions attendance-modal-actions">
              <Button
                className="button button-danger modal-button"
                disabled={attendanceSaving}
                onClick={() => void deleteAttendance()}
                type="button"
              >
                삭제
              </Button>
              <Button
                className="button button-primary modal-button"
                disabled={attendanceSaving}
                type="submit"
              >
                {attendanceSaving ? "저장 중…" : "저장"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {attendanceStatusEdit && (
        <Dialog
          aria-labelledby="attendance-status-title"
          onClose={() => {
            if (!saving) setAttendanceStatusEdit(null);
          }}
          open
        >
          <form
            className="punch-modal attendance-edit-modal"
            onSubmit={(event) => {
              event.preventDefault();
              void saveAttendanceStatus(attendanceStatusEdit);
            }}
          >
            <Button
              aria-label="닫기"
              className="modal-close"
              disabled={saving}
              onClick={() => setAttendanceStatusEdit(null)}
              type="button"
            >
              <X size={21} />
            </Button>
            <div className="modal-icon modal-icon-in"><CalendarDays size={25} /></div>
            <p className="eyebrow">EDIT ATTENDANCE STATUS</p>
            <h2 id="attendance-status-title">{attendanceStatusEdit.employeeName} 근태 상태 수정</h2>
            <p>{attendanceStatusEdit.workDate}</p>
            <div className="attendance-edit-fields">
              <label>
                근태 상태
                <MaterialSelect
                  aria-label="근태 상태"
                  onChange={(event) =>
                    setAttendanceStatusEdit({
                      ...attendanceStatusEdit,
                      status: event.target.value as AttendanceStatusEdit["status"],
                    })
                  }
                  value={attendanceStatusEdit.status}
                >
                  <MenuItem value="absent">결근</MenuItem>
                  {attendanceStatusEdit.originalStatus === "absent" && (
                    <MenuItem value="present">정상 출근</MenuItem>
                  )}
                  <MenuItem value="late">지각</MenuItem>
                  <MenuItem value="early_leave">조퇴</MenuItem>
                  <MenuItem value="late_early">지각 · 조퇴</MenuItem>
                </MaterialSelect>
              </label>
              {attendanceStatusEdit.originalStatus === "absent" &&
                attendanceStatusEdit.status !== "absent" &&
                attendanceStatusEdit.status !== "none" && (
                  <>
                    <label>
                      출근 시각
                      <MaterialInput
                        onChange={(event) =>
                          setAttendanceStatusEdit({
                            ...attendanceStatusEdit,
                            clockIn: event.target.value,
                          })
                        }
                        required
                        step="60"
                        type="time"
                        value={attendanceStatusEdit.clockIn}
                      />
                    </label>
                    <label>
                      퇴근 시각
                      <MaterialInput
                        onChange={(event) =>
                          setAttendanceStatusEdit({
                            ...attendanceStatusEdit,
                            clockOut: event.target.value,
                          })
                        }
                        step="60"
                        type="time"
                        value={attendanceStatusEdit.clockOut}
                      />
                    </label>
                    {attendanceStatusEdit.clockOut && (
                      <label className="attendance-next-day">
                        <Checkbox
                          checked={attendanceStatusEdit.clockOutNextDay}
                          onChange={(event) =>
                            setAttendanceStatusEdit({
                              ...attendanceStatusEdit,
                              clockOutNextDay: event.target.checked,
                            })
                          }
                        />
                        퇴근은 다음 날
                      </label>
                    )}
                    <p className="form-hint">선택한 날짜에 기록합니다. 퇴근 시각을 비우면 근무 중으로 기록합니다.</p>
                  </>
                )}
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="modal-actions attendance-modal-actions">
              <Button
                className="button button-danger modal-button"
                disabled={saving}
                onClick={() => {
                  if (window.confirm("이 근태 상태를 삭제할까요? 출퇴근 기록은 유지됩니다.")) {
                    void saveAttendanceStatus({ ...attendanceStatusEdit, status: "none" });
                  }
                }}
                type="button"
              >
                상태 삭제
              </Button>
              <Button
                className="button button-primary modal-button"
                disabled={saving}
                type="submit"
              >
                {saving ? "저장 중…" : "저장"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {newAttendance && (
        <Dialog
          aria-labelledby="attendance-add-title"
          onClose={() => {
            if (!saving) setNewAttendance(null);
          }}
          open
        >
          <form className="punch-modal attendance-edit-modal" onSubmit={saveNewAttendance}>
            <Button
              aria-label="닫기"
              className="modal-close"
              disabled={saving}
              onClick={() => setNewAttendance(null)}
              type="button"
            >
              <X size={21} />
            </Button>
            <div className="modal-icon modal-icon-in"><CalendarDays size={25} /></div>
            <p className="eyebrow">ADD ATTENDANCE</p>
            <h2 id="attendance-add-title">근태 등록</h2>
            <p>{newAttendance.workDate} · 한국 표준시</p>
            <div className="attendance-edit-fields">
              <label>
                직원
                <MaterialSelect
                  aria-label="직원"
                  onChange={(event) =>
                    setNewAttendance({ ...newAttendance, employeeId: event.target.value })
                  }
                  required
                  value={newAttendance.employeeId}
                >
                  <MenuItem value="" disabled>직원 선택</MenuItem>
                  {employees.filter((employee) => employee.active === 1).map((employee) => (
                    <MenuItem key={employee.id} value={employee.id}>{employee.name}</MenuItem>
                  ))}
                </MaterialSelect>
              </label>
              <label>
                출근 시각
                <MaterialInput
                  onChange={(event) =>
                    setNewAttendance({ ...newAttendance, clockIn: event.target.value })
                  }
                  required
                  step="60"
                  type="time"
                  value={newAttendance.clockIn}
                />
              </label>
              <label>
                퇴근 시각
                <MaterialInput
                  onChange={(event) =>
                    setNewAttendance({ ...newAttendance, clockOut: event.target.value })
                  }
                  step="60"
                  type="time"
                  value={newAttendance.clockOut}
                />
              </label>
              {newAttendance.clockOut && (
                <label className="attendance-next-day">
                  <Checkbox
                    checked={newAttendance.clockOutNextDay}
                    onChange={(event) =>
                      setNewAttendance({ ...newAttendance, clockOutNextDay: event.target.checked })
                    }
                  />
                  퇴근은 다음 날
                </label>
              )}
              <p className="form-hint">선택한 날짜에 기록합니다. 퇴근 시각을 비우면 근무 중으로 기록합니다.</p>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="modal-actions">
              <Button
                className="button button-primary modal-button"
                disabled={saving || !newAttendance.employeeId}
                type="submit"
              >
                {saving ? "저장 중…" : "등록"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </main>
  );
}
