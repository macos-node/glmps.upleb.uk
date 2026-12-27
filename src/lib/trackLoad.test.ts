import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackLoad } from "./trackLoad";

const setup = () => {
  const cb = { onDone: vi.fn(), onFail: vi.fn(), onRetry: vi.fn() };
  return { ...cb, load: trackLoad({ ...cb, silenceMs: 3000, retryMs: 1000 }) };
};
const tick = () => Promise.resolve();

describe("trackLoad", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
  afterEach(() => void vi.useRealTimers());

  it("EOSE alone is a finished load", async () => {
    const t = setup();
    t.load.oneose();
    await tick();
    expect(t.onDone).toHaveBeenCalledOnce();
    expect(t.onFail).not.toHaveBeenCalled();
  });

  it("EOSE with a close in the same tick is a failure, then a retry", async () => {
    const t = setup();
    t.load.oneose();
    t.load.onclose();
    await tick();
    expect(t.onDone).not.toHaveBeenCalled();
    expect(t.onFail).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(t.onRetry).toHaveBeenCalledOnce();
  });

  it("a drop after the load finished is not a failure", async () => {
    const t = setup();
    t.load.oneose();
    await tick();
    t.load.onclose();
    vi.advanceTimersByTime(5000);
    expect(t.onFail).not.toHaveBeenCalled();
    expect(t.onRetry).not.toHaveBeenCalled();
  });

  it("silence is a failure, but events keep a slow load going", () => {
    const t = setup();
    vi.advanceTimersByTime(2000);
    t.load.heard();
    vi.advanceTimersByTime(2000);
    expect(t.onFail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(t.onFail).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(t.onRetry).toHaveBeenCalledOnce();
  });

  it("does nothing once disposed", async () => {
    const t = setup();
    t.load.onclose();
    t.load.dispose();
    vi.advanceTimersByTime(5000);
    expect(t.onRetry).not.toHaveBeenCalled();
  });
});
