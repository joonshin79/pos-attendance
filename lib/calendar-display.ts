export const ATTENDANCE_STATUS_LABELS = {
  absent: "결근",
  late: "지각",
  early_leave: "조퇴",
  late_early: "지각 · 조퇴",
} as const;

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
