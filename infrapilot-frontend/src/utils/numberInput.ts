import type React from "react";

/**
 * Strips leading zeros from numeric input strings (e.g. "090" -> "90", "00" -> "0", "0.5" -> "0.5")
 * while keeping empty string or decimal inputs intact for clean controlled editing.
 */
export function sanitizeNumberString(raw: string): string {
  return raw.replace(/^0+(?=\d)/, "");
}

/**
 * Normalizes an HTML number/text input element's DOM value to strip leading zeros immediately
 * and returns either "" (when cleared) or a non-negative number.
 */
export function parseNonNegativeInput(e: React.ChangeEvent<HTMLInputElement>): number | "" {
  const raw = e.target.value;
  const cleaned = sanitizeNumberString(raw);
  if (cleaned !== raw) {
    e.target.value = cleaned;
  }
  if (cleaned === "") return "";
  const num = Number(cleaned);
  return isNaN(num) ? "" : Math.max(0, num);
}

/**
 * Normalizes an HTML number/text input element's DOM value and returns the cleaned string.
 */
export function sanitizeStringNumberChange(e: React.ChangeEvent<HTMLInputElement>): string {
  const raw = e.target.value;
  const cleaned = sanitizeNumberString(raw);
  if (cleaned !== raw) {
    e.target.value = cleaned;
  }
  return cleaned;
}
