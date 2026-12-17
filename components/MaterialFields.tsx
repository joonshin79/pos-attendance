"use client";

import Select, { type SelectChangeEvent } from "@mui/material/Select";
import TextField from "@mui/material/TextField";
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
