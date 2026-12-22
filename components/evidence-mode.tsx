"use client";

import { useId } from "react";
import { modeDescriptions } from "../lib/guide";
import type { Mode } from "../lib/model";

const options: { value: Mode; label: string }[] = [
  { value: "filtered", label: "Evidence-filtered" },
  { value: "exploratory", label: "All records" },
];

/** A native radio group, styled to avoid the OS-specific blue select menu. */
export function EvidenceModeControl({ mode, onMode, disabled = false }: {
  mode: Mode;
  onMode: (mode: Mode) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className="evidence-scope" disabled={disabled} aria-describedby={`${id}-note`}>
      <legend>Evidence scope</legend>
      <div className="evidence-options">
        {options.map(option => (
          <label className="evidence-choice" key={option.value}>
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={mode === option.value}
              onChange={() => onMode(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      <p id={`${id}-note`} className="evidence-mode-note">{modeDescriptions[mode]}</p>
    </fieldset>
  );
}
