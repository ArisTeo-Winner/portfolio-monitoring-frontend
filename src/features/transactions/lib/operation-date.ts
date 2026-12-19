// Operation-date contract (ADR fecha de operación).
//
// The backend accepts `localExecutionTime`: a plaza wall-clock WITHOUT offset
// ("2026-08-28T12:00" or "...T12:00:00", minutes required / seconds optional).
// The backend assigns the market zone (by exchange/currency) and derives
// executedAtUtc + transactionDate from it. Sending it — instead of a browser-zone
// OffsetDateTime — is what keeps the operation date tied to the market (the buy
// ticket's date), so the list, the editor and the ticket all agree and no
// hour/day shift happens when registering from another timezone.
//
// These helpers convert between that wall-clock and the value of an
// <input type="datetime-local"> ("YYYY-MM-DDTHH:MM"), always LITERALLY — never
// through `new Date()`, which would re-interpret the string in the browser's zone.

/**
 * A `datetime-local` input value is already a zone-less wall-clock, which is
 * exactly what `localExecutionTime` expects — pass it through unchanged.
 */
export function inputToLocalExecutionTime(input: string): string {
  return input;
}

/**
 * Stored `localExecutionTime` → `datetime-local` input value, taken literally
 * (string slice, no timezone conversion). Accepts both "T12:00" and "T12:00:00".
 * Returns "" when the value cannot be parsed, so the caller can fall back.
 */
export function localExecutionTimeToInput(wallClock: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(wallClock);
  return match ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}` : "";
}
