"use client";

import { useState } from "react";

/** Keeps what the person types, so the field can be empty while they change it. */
export function NumberField({ label, value, onChange, step = 0.1, ...limits }: {
  label: string; value?: number; onChange: (value: number) => void; min: number; max: number; step?: number;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  return (
    <label className="text-sm font-semibold">{label}
      <input type="number" inputMode="decimal" required step={step} {...limits} value={text} className="field mt-1 w-full text-base font-normal"
        onChange={(e) => { setText(e.target.value); onChange(e.target.valueAsNumber); }} />
    </label>
  );
}
