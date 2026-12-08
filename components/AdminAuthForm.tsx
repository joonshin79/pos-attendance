"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";

export function AdminAuthForm({ mode }: { mode: "setup" | "login" }) {
  const router = useRouter();
  const isSetup = mode === "setup";
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (isSetup && pin !== confirmPin) {
      setError("PIN이 서로 다릅니다.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "요청을 처리하지 못했습니다.");
      router.replace(isSetup ? "/admin" : "/admin");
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
      <section className="auth-card">
        <div className="auth-mark"><KeyRound size={25} /></div>
        <p className="eyebrow">{isSetup ? "POS ADMIN SETUP" : "ADMIN SIGN IN"}</p>
        <h1>{isSetup ? "관리자 PIN 설정" : "관리자 로그인"}</h1>
        <p className="auth-description">
          {isSetup
            ? "관리 메뉴를 보호할 숫자 PIN을 설정해 주세요."
            : "등록한 관리자 PIN을 입력해 주세요."}
        </p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            관리자 PIN
            <input
              autoComplete={isSetup ? "new-password" : "current-password"}
              autoFocus
              inputMode="numeric"
              maxLength={12}
              minLength={6}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
              pattern="[0-9]{6,12}"
              placeholder="숫자 6~12자리"
              required
              type="password"
              value={pin}
            />
          </label>
          {isSetup && (
            <label>
              PIN 확인
              <input
                autoComplete="new-password"
                inputMode="numeric"
                maxLength={12}
                minLength={6}
                onChange={(event) =>
                  setConfirmPin(event.target.value.replace(/\D/g, ""))
                }
                pattern="[0-9]{6,12}"
                placeholder="PIN을 한 번 더 입력"
                required
                type="password"
                value={confirmPin}
              />
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" disabled={saving}>
            {saving ? "확인 중..." : isSetup ? "관리자 PIN 저장" : "관리자 로그인"}
          </button>
        </form>
        <Link className="auth-back" href="/">대시보드 화면으로</Link>
      </section>
    </main>
  );
}
