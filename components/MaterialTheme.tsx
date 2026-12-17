"use client";

import { createTheme, ThemeProvider } from "@mui/material/styles";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { koKR } from "@mui/x-date-pickers/locales";
import { validateCalendarTimeInputs } from "@/lib/calendar-display";
import "dayjs/locale/ko";
import type { ReactNode } from "react";

class KoreanTimeAdapter extends AdapterDayjs {
  constructor(...args: ConstructorParameters<typeof AdapterDayjs>) {
    super(...args);
    const parse = this.parse;
    this.parse = (value, format) => {
      if (format === "A hh:mm" || format === "A hh mm") {
        const normalized = format === "A hh mm" ? value.replace(/ (\d\d)$/, ":$1") : value;
        if (/^(오전|오후) (0[1-9]|1[0-2]):[0-5]\d$/.test(normalized)) {
          // Day.js incorrectly parses Korean 오후 12 as midnight.
          const { clockIn } = validateCalendarTimeInputs(normalized, "");
          return parse(clockIn, "HH:mm");
        }
      }
      return parse(value, format);
    };
  }
}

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
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider
        dateAdapter={KoreanTimeAdapter}
        adapterLocale="ko"
        localeText={{
          ...koKR.components.MuiLocalizationProvider.defaultProps.localeText,
          fieldMeridiemPlaceholder: () => "오전/오후",
        }}
      >
        {children}
      </LocalizationProvider>
    </ThemeProvider>
  );
}
