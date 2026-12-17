"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Notice = {
  text: string;
  visible: boolean;
};

export function useNotice() {
  const [notice, setNotice] = useState<Notice>({ text: "", visible: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((text: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setNotice({ text, visible: Boolean(text) });
    timer.current = text
      ? setTimeout(() => {
          setNotice((current) => ({ ...current, visible: false }));
          timer.current = null;
        }, 2000)
      : null;
  }, []);

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  return [notice, showNotice] as const;
}

export function NoticeStack({ notices }: {
  notices: Array<Notice & { kind: "success" | "error" }>;
}) {
  const visible = notices.filter((notice) => notice.visible);
  if (!visible.length) return null;

  return (
    <div className="notice-stack">
      {visible.map((notice, index) => (
        <div
          className={`notice notice-${notice.kind}`}
          key={`${notice.kind}-${index}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </div>
      ))}
    </div>
  );
}
