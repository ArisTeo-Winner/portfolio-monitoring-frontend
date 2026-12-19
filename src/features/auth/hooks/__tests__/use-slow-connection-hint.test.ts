import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSlowConnectionHint } from "@/features/auth/hooks/use-slow-connection-hint";

describe("useSlowConnectionHint", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays hidden while inactive", () => {
    const { result } = renderHook(() => useSlowConnectionHint(false, 4000));
    expect(result.current).toBe(false);
  });

  it("stays hidden before the delay elapses (fast response)", () => {
    const { result } = renderHook(() => useSlowConnectionHint(true, 4000));
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(result.current).toBe(false);
  });

  it("reveals the hint once the request outlasts the delay", () => {
    const { result } = renderHook(() => useSlowConnectionHint(true, 4000));
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(result.current).toBe(true);
  });

  it("resets to hidden when the request finishes", () => {
    const { result, rerender } = renderHook(({ active }) => useSlowConnectionHint(active, 4000), {
      initialProps: { active: true },
    });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(result.current).toBe(true);

    rerender({ active: false });
    expect(result.current).toBe(false);
  });
});
