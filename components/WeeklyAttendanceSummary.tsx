import { ATTENDANCE_STATUS_LABELS } from "@/lib/calendar-display";
import { formatHours, formatKstClock } from "@/lib/format";
import { getKstDayName } from "@/lib/time";
import type { getWeeklyAttendanceSummary } from "@/lib/weekly-attendance";

export function WeeklyAttendanceSummary({
  summary,
}: {
  summary: ReturnType<typeof getWeeklyAttendanceSummary>;
}) {
  return (
    <>
      <section className="weekly-hours-panel">
        <div className="weekly-hours-heading">
          <strong>직원별 주간 합계</strong>
          <span>휴게시간 제외</span>
        </div>
        <div className="weekly-hours-summary">
          {summary.employeeTotals.map((employee) => (
            <div key={employee.id}>
              <strong>{employee.name}</strong>
              <span>{formatHours(employee.totalWorkedMinutes)}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="schedule-days">
        {summary.days.map(({ date, entries, totalWorkedMinutes }) => (
          <section className="schedule-day-card" key={date}>
            <header>
              <div>
                <strong>{getKstDayName(date)}</strong>
                <span>{date}</span>
              </div>
              <span className="schedule-day-count">
                {formatHours(totalWorkedMinutes)} 합계
              </span>
            </header>
            <div className="schedule-day-employees">
              {entries.length === 0 ? (
                <p className="empty-copy">근태 기록이 없습니다.</p>
              ) : (
                entries.map((entry) => (
                  <div className="schedule-employee" key={entry.employeeId}>
                    <div className="schedule-attendance-copy">
                      <div className="schedule-employee-heading">
                        <strong>{entry.employeeName}</strong>
                        <span className={`schedule-status ${
                          entry.status
                            ? `calendar-status-${entry.status}`
                            : entry.inProgress
                              ? "event-open"
                              : "event-attendance"
                        }`}>
                          {entry.status
                            ? ATTENDANCE_STATUS_LABELS[entry.status]
                            : entry.inProgress ? "근무" : "출근"}
                        </span>
                      </div>
                      {(entry.shifts.length > 0 || !entry.status) && (
                        <span className="schedule-shift-times">
                          {entry.shifts.map((shift) =>
                            `${formatKstClock(shift.clock_in)} ~ ${
                              shift.clock_out
                                ? formatKstClock(shift.clock_out)
                                : "근무 중"
                            }`,
                          ).join(" · ") || "시간 기록"}
                        </span>
                      )}
                    </div>
                    <strong className="schedule-worked-hours">
                      {formatHours(entry.workedMinutes)}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
