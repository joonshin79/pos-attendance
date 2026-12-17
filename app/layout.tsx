import type { Metadata } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { MaterialTheme } from "@/components/MaterialTheme";
import "@fontsource/nanum-gothic/korean-400.css";
import "@fontsource/nanum-gothic/korean-700.css";
import "@fontsource/nanum-gothic/latin-400.css";
import "@fontsource/nanum-gothic/latin-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "근태관리 — POS 출퇴근 기록부",
  description: "매장 직원 출퇴근과 근무·급여 현황을 관리합니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <MaterialTheme>{children}</MaterialTheme>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
