export type EmployeeInput = {
  name?: unknown;
  employmentType?: unknown;
  monthlySalary?: unknown;
  wageMode?: unknown;
  hourlyWage?: unknown;
  weeklyHours?: unknown;
  dailyBreakMinutes?: unknown;
};

export type ParsedEmployee = {
  name: string;
  employmentType: "hourly" | "regular";
  monthlySalary: number | null;
  wageMode: "fixed" | "minimum";
  hourlyWage: number | null;
  weeklyHours: number;
  dailyBreakMinutes: number;
};

export function parseEmployee(body: EmployeeInput): ParsedEmployee {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const rawEmploymentType = body.employmentType ?? "hourly";
  if (rawEmploymentType !== "hourly" && rawEmploymentType !== "regular") {
    throw new Error("고용 형태를 선택해 주세요.");
  }
  const employmentType: ParsedEmployee["employmentType"] = rawEmploymentType;
  let wageMode: ParsedEmployee["wageMode"] = "fixed";
  let monthlySalary: number | null = null;
  let hourlyWage: number | null = null;

  if (employmentType === "regular") {
    const value = Number(body.monthlySalary);
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error("월급은 1원 이상 정수로 입력해 주세요.");
    }
    monthlySalary = value;
  } else {
    if (body.wageMode !== "fixed" && body.wageMode !== "minimum") {
      throw new Error("시급 유형을 선택해 주세요.");
    }
    wageMode = body.wageMode;
    const value =
      body.hourlyWage === "" || body.hourlyWage === null ||
      body.hourlyWage === undefined
        ? null
        : Number(body.hourlyWage);
    if (
      (wageMode === "fixed" &&
        (value === null || !Number.isInteger(value) || value <= 0)) ||
      (wageMode === "minimum" && value !== null)
    ) {
      throw new Error("고정 시급을 확인해 주세요.");
    }
    hourlyWage = value;
  }

  const weeklyHours = Number(body.weeklyHours);
  const dailyBreakMinutes = Number(body.dailyBreakMinutes);
  if (!name || name.length > 60) throw new Error("직원 이름을 1~60자로 입력해 주세요.");
  if (!Number.isFinite(weeklyHours) || weeklyHours < 0 || weeklyHours > 80) {
    throw new Error("주 소정근로시간은 0~80시간으로 입력해 주세요.");
  }
  if (
    !Number.isInteger(dailyBreakMinutes) ||
    dailyBreakMinutes < 0 ||
    dailyBreakMinutes > 600
  ) {
    throw new Error("일 휴게시간은 0~600분으로 입력해 주세요.");
  }
  return {
    name,
    employmentType,
    monthlySalary: employmentType === "regular" ? monthlySalary : null,
    wageMode,
    hourlyWage,
    weeklyHours,
    dailyBreakMinutes,
  };
}
