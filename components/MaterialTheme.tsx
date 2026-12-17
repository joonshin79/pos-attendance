"use client";

import { createTheme, ThemeProvider } from "@mui/material/styles";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: {
    primary: { main: "#187a5b", dark: "#126448" },
    error: { main: "#b6493d" },
    background: { default: "#f3f6f4", paper: "#ffffff" },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Nanum Gothic", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif',
    button: { fontWeight: 700, textTransform: "none" },
  },
  components: {
    MuiDialog: {
      defaultProps: { maxWidth: false },
      styleOverrides: {
        paper: {
          background: "transparent",
          boxShadow: "none",
          margin: 18,
          maxWidth: 430,
          overflowY: "visible",
          width: "100%",
        },
      },
    },
  },
});

export function MaterialTheme({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
