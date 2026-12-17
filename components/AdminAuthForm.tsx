"use client";

import { MaterialInput } from "@/components/MaterialFields";
import { NoticeStack, useNotice } from "@/components/NoticeToast";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Paper from "@mui/material/Paper";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";

export function AdminAuthForm({ mode }: { mode: "setup" | "login" }) {
  const router = useRouter();
  const isSetup = mode === "setup";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useNotice();
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (isSetup && password !== confirmPassword) {
      setError("비밀번호가 서로 다릅니다.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSetup ? { password } : { password, remember }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "요청을 처리하지 못했습니다.");
      router.replace("/");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "요청을 처리하지 못했습니다.",
      );
      setSaving(false);
    }
  }

  return (
    <main className="auth-page">
      <Paper component="section" elevation={0} className="auth-card">
        <div className="auth-mark"><KeyRound size={25} /></div>
        <p className="eyebrow">{isSetup ? "POS ADMIN SETUP" : "DASHBOARD SIGN IN"}</p>
        <h1>{isSetup ? "관리자 비밀번호 설정" : "대시보드 로그인"}</h1>
        <p className="auth-description">
          {isSetup
            ? "대시보드와 관리 메뉴를 보호할 비밀번호를 설정해 주세요."
            : "대시보드와 관리자 페이지에 사용할 관리자 비밀번호를 입력해 주세요."}
        </p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            관리자 비밀번호
            <MaterialInput
              autoComplete={isSetup ? "new-password" : "current-password"}
              autoFocus
              maxLength={128}
              minLength={isSetup ? 8 : 6}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={isSetup ? "8자 이상" : "관리자 비밀번호 입력"}
              required
              type="password"
              value={password}
            />
          </label>
          {isSetup && (
            <label>
              비밀번호 확인
              <MaterialInput
                autoComplete="new-password"
                maxLength={128}
                minLength={8}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="비밀번호를 한 번 더 입력"
                required
                type="password"
                value={confirmPassword}
              />
            </label>
          )}
          {!isSetup && (
            <label className="remember-login">
              <Checkbox
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              이 기기에서 자동 로그인
            </label>
          )}
          <NoticeStack notices={[{ ...error, kind: "error" }]} />
          <Button className="button button-primary auth-submit" disabled={saving} type="submit">
            {saving ? "확인 중..." : isSetup ? "비밀번호 저장" : "대시보드 열기"}
          </Button>
        </form>
        {isSetup && <Link className="auth-back" href="/">대시보드 화면으로</Link>}
      </Paper>
    </main>
  );
}
