"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { MaterialInput } from "@/components/MaterialFields";
import { NoticeStack, useNotice } from "@/components/NoticeToast";

export function AdminGate() {
  const [unlocked, setUnlocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useNotice();

  useEffect(() => {
    let active = true;
    void fetch("/api/admin/logout", { method: "POST" })
      .then((response) => {
        if (!response.ok) throw new Error("이전 관리자 세션을 종료하지 못했습니다.");
      })
      .catch((logoutError) => {
        if (active) {
          setError(
            logoutError instanceof Error
              ? logoutError.message
              : "이전 관리자 세션을 종료하지 못했습니다.",
          );
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    const clearSessionOnLeave = () => {
      void fetch("/api/admin/logout", {
        method: "POST",
        keepalive: true,
      });
    };
    window.addEventListener("pagehide", clearSessionOnLeave);
    return () => {
      active = false;
      window.removeEventListener("pagehide", clearSessionOnLeave);
    };
  }, [setError]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "관리자 비밀번호를 확인해 주세요.");
      setUnlocked(true);
      setPassword("");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "관리자 로그인에 실패했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (unlocked) return <AdminDashboard />;

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-mark"><KeyRound size={25} /></div>
        <p className="eyebrow">ADMIN ACCESS</p>
        <h1>관리자 인증</h1>
        <p className="auth-description">
          관리자 페이지에 들어올 때마다 비밀번호를 입력해야 합니다.
        </p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            관리자 비밀번호
            <MaterialInput
              autoComplete="current-password"
              autoFocus
              maxLength={128}
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="비밀번호 입력"
              required
              type="password"
              value={password}
            />
          </label>
          <NoticeStack notices={[{ ...error, kind: "error" }]} />
          <button className="button button-primary auth-submit" disabled={busy || !ready}>
            {!ready ? "준비 중…" : busy ? "확인 중…" : "관리자 페이지 열기"}
          </button>
        </form>
        <Link className="auth-back" href="/">대시보드 화면으로</Link>
      </section>
    </main>
  );
}
