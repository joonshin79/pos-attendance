"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import Paper from "@mui/material/Paper";
import { NoticeStack, useNotice } from "@/components/NoticeToast";

import { Clock3, LogIn, LogOut, Settings2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  formatKstClock,
  formatPosDate,
  formatPosTime,
} from "@/lib/format";

type PosEmployee = {
  id: string;
  name: string;
  attendance_id: string | null;
  clock_in: string | null;
};

type PunchAction = "clock_in" | "clock_out";

function PosClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="clock-readout" aria-label="한국 표준시">
      <span>{formatPosDate(now)}</span>
      <strong>{formatPosTime(now)}</strong>
      <small>KST · 서울</small>
    </div>
  );
}

export function PosDashboard() {
  const router = useRouter();
  const [employees, setEmployees] = useState<PosEmployee[]>([]);
  const [selected, setSelected] = useState<{
    employee: PosEmployee;
    action: PunchAction;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useNotice();
  const [message, setMessage] = useNotice();
  const [sessionExpired, setSessionExpired] = useState(false);
  const notices = [
    { ...message, kind: "success" as const },
    { ...error, kind: "error" as const },
  ];

  const refresh = useCallback(async () => {
    const response = await fetch("/api/pos/employees", { cache: "no-store" });
    if (response.status === 401) setSessionExpired(true);
    const result = (await response.json()) as {
      employees?: PosEmployee[];
      error?: string;
    };
    if (!response.ok) throw new Error(result.error ?? "직원 정보를 불러오지 못했습니다.");
    setEmployees(result.employees ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refresh();
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "직원 정보를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [refresh, setError]);

  async function submitPunch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/pos/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: selected.employee.id,
          action: selected.action,
        }),
      });
      if (response.status === 401) setSessionExpired(true);
      const result = (await response.json()) as {
        error?: string;
        clockAt?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "출퇴근 기록을 저장하지 못했습니다.");
      const actionLabel = selected.action === "clock_in" ? "출근" : "퇴근";
      setMessage(
        `${selected.employee.name}님 ${actionLabel} 기록을 ${result.clockAt ? formatKstClock(result.clockAt) : ""} 저장했습니다.`,
      );
      setSelected(null);
      try {
        await refresh();
      } catch (refreshError) {
        setError(
          `기록은 저장했지만 직원 상태를 새로고침하지 못했습니다: ${
            refreshError instanceof Error
              ? refreshError.message
              : "직원 정보를 불러오지 못했습니다."
          }`,
        );
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "출퇴근 기록을 저장하지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }

  const workingCount = employees.filter((employee) => employee.attendance_id).length;

  return (
    <main className="pos-page">
      <header className="pos-header">
        <div className="brand-lockup">
          <span className="brand-mark"><Clock3 size={24} /></span>
          <div>
            <strong>근태관리</strong>
            <span>POS 출퇴근 기록</span>
          </div>
        </div>
        <div className="header-right">
          <PosClock />
          <Link className="admin-link" href="/admin">
            <Settings2 size={20} />
            <span>관리자</span>
          </Link>
        </div>
      </header>

      <section className="pos-content">
        <div className="pos-intro">
          <div>
            <p className="eyebrow">TODAY AT THE STORE</p>
            <h1>직원별 출퇴근</h1>
            <p>직원 카드를 선택하고 출근 또는 퇴근을 눌러 기록해 주세요.</p>
          </div>
          <div className="working-counter">
            <span className="status-dot" />
            <strong>{workingCount}</strong>
            <span>현재 근무 중</span>
          </div>
        </div>

        {!selected && <NoticeStack notices={notices} />}
        {sessionExpired && (
          <Button className="button button-primary" onClick={() => {
            router.replace("/");
            router.refresh();
          }} type="button">
            다시 로그인
          </Button>
        )}
        {loading ? (
          <div className="empty-panel">직원 목록을 불러오는 중입니다…</div>
        ) : employees.length === 0 && !error.text ? (
          <div className="empty-panel">
            <strong>등록된 직원이 없습니다.</strong>
            <span>관리자 화면에서 직원을 먼저 등록해 주세요.</span>
            <Link className="button button-primary" href="/admin">직원 등록하기</Link>
          </div>
        ) : employees.length > 0 ? (
          <div className="employee-grid">
            {employees.map((employee) => {
              const isWorking = Boolean(employee.attendance_id);
              return (
                <Paper
                  component="article"
                  elevation={0}
                  className={`employee-card ${isWorking ? "employee-card-working" : ""}`}
                  key={employee.id}
                >
                  <div className="employee-card-top">
                    <div className={`employee-avatar ${isWorking ? "avatar-working" : ""}`}>
                      {employee.name.slice(0, 1)}
                    </div>
                    <div className="employee-heading">
                      <h2>{employee.name}</h2>
                      <p className={isWorking ? "working-label" : "off-label"}>
                        {isWorking
                          ? `근무 중 · ${employee.clock_in ? formatKstClock(employee.clock_in) : ""} 출근`
                          : "출근 전"}
                      </p>
                    </div>
                    {isWorking && <span className="working-pill">근무 중</span>}
                  </div>
                  <div className="punch-actions">
                    <Button
                      className="punch-button punch-in"
                      disabled={isWorking}
                      onClick={() => {
                        setError("");
                        setSelected({ employee, action: "clock_in" });
                      }}
                      type="button"
                    >
                      <LogIn size={23} strokeWidth={2.5} />
                      출근
                    </Button>
                    <Button
                      className={`punch-button punch-out ${isWorking ? "punch-out-ready" : ""}`}
                      disabled={!isWorking}
                      onClick={() => {
                        setError("");
                        setSelected({ employee, action: "clock_out" });
                      }}
                      type="button"
                    >
                      <LogOut size={23} strokeWidth={2.5} />
                      퇴근
                    </Button>
                  </div>
                </Paper>
              );
            })}
          </div>
        ) : null}
      </section>

      {selected && (
        <Dialog
          aria-labelledby="punch-title"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
          open
        >
          <form className="punch-modal" onSubmit={submitPunch}>
            <Button
              aria-label="닫기"
              className="modal-close"
              disabled={busy}
              onClick={() => setSelected(null)}
              type="button"
            >
              <X size={21} />
            </Button>
            <div className={`modal-icon ${selected.action === "clock_in" ? "modal-icon-in" : "modal-icon-out"}`}>
              {selected.action === "clock_in" ? <LogIn size={25} /> : <LogOut size={25} />}
            </div>
            <p className="eyebrow">PUNCH CONFIRMATION</p>
            <h2 id="punch-title">{selected.employee.name}님 {selected.action === "clock_in" ? "출근" : "퇴근"}</h2>
            <p>이 출퇴근 기록을 저장할까요?</p>
            <NoticeStack notices={notices} />
            <div className="modal-actions">
              <Button
                className={`button modal-button ${selected.action === "clock_in" ? "button-primary" : "button-danger"}`}
                disabled={busy}
                type="submit"
              >
                {busy ? "저장 중…" : "저장"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </main>
  );
}
