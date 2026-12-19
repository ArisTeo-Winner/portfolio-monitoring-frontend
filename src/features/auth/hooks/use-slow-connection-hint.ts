"use client";

import { useEffect, useState } from "react";

/**
 * Shows a reassuring "still working" hint only when an in-flight request is
 * taking longer than expected — e.g. the backend on Render is waking from a
 * cold start (first request after idle can take tens of seconds). The hint
 * stays hidden on fast responses so it never alarms users needlessly.
 *
 * @param active   true while the request is in flight (the form's `pending`).
 * @param delayMs  how long to wait before revealing the hint (default 4s).
 * @returns        true once `active` has been continuously true for `delayMs`.
 */
export function useSlowConnectionHint(active: boolean, delayMs = 4000): boolean {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) {
      setSlow(false);
      return;
    }

    const timer = setTimeout(() => setSlow(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);

  return slow;
}
