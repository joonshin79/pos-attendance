const currencyFormatter = new Intl.NumberFormat("ko-KR", {
  style: "currency",
  currency: "KRW",
  maximumFractionDigits: 0,
});

const clockFormatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const posDateFormatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});

const posTimeFormatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatCurrency(value: number) {
  return currencyFormatter.format(value);
}

export function formatHours(minutes: number) {
  return `${(minutes / 60).toFixed(1)}시간`;
}

export function formatKstClock(value: string) {
  return clockFormatter.format(new Date(value));
}

export function formatPosDate(date: Date) {
  return posDateFormatter.format(date);
}

export function formatPosTime(date: Date) {
  return posTimeFormatter.format(date);
}
