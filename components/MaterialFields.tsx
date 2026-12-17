"use client";

import Select, { type SelectChangeEvent } from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import dayjs from "dayjs";
import type { ComponentProps } from "react";

export function MaterialInput({
  value, onChange, type, required, disabled, ...htmlInput
}: ComponentProps<"input">) {
  return (
    <TextField
      className="material-input"
      disabled={disabled}
      fullWidth
      onChange={onChange}
      required={required}
      slotProps={{ htmlInput, root: { component: "span" } }}
      type={type}
      value={value}
    />
  );
}

export function MaterialTimePicker({
  label, name, value, onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <TimePicker
      ampm
      className="attendance-time-field"
      format="A hh:mm"
      label={label}
      name={name}
      onChange={(time) => onChange(time?.isValid() ? time.format("HH:mm") : "")}
      slotProps={{
        actionBar: { actions: ["accept"] },
        field: { clearable: true },
        mobilePaper: { className: "picker-mobile-paper" },
        textField: { fullWidth: true },
      }}
      timeSteps={{ minutes: 1 }}
      value={value ? dayjs(`2000-01-01T${value}`) : null}
    />
  );
}

export function MaterialDatePicker({
  label, name, value, onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const date = value ? dayjs(new Date(`${value}T00:00:00`)) : null;
  const year = date?.isValid() ? date.year() : dayjs().year();
  return (
    <DatePicker
      format="YYYY-MM-DD"
      label={label}
      maxDate={dayjs("2000-12-31").year(Math.min(9999, year + 100))}
      minDate={dayjs("2000-01-01").year(Math.max(1, year - 100))}
      name={name}
      onChange={(date) => onChange(date?.isValid() ? date.format("YYYY-MM-DD") : "")}
      slotProps={{
        actionBar: { actions: ["accept"] },
        calendarHeader: { format: "YYYY[년] M[월]" },
        mobilePaper: { className: "picker-mobile-paper" },
        textField: { fullWidth: true },
        toolbar: { toolbarFormat: "M[월] D[일]" },
      }}
      value={date}
    />
  );
}

type MaterialSelectProps = {
  "aria-label": string;
  children: React.ReactNode;
  onChange: (event: SelectChangeEvent<string>) => void;
  required?: boolean;
  value: string;
};

export function MaterialSelect({ children, "aria-label": label, ...props }: MaterialSelectProps) {
  return (
    <Select
      className="material-select"
      displayEmpty
      fullWidth
      inputProps={{ "aria-label": label }}
      {...props}
    >
      {children}
    </Select>
  );
}
