// Tells a finished load from a failed one. nostr-tools' pool reports a relay
// it can't reach as EOSE followed at once by a close, and after 4.4s it
// reports EOSE whether or not the relay sent one. Taken at its word, a dead or
// slow relay would look like an empty or complete catalogue.

/** Pass as `maxWait` with these callbacks, so the pool never invents an EOSE:
 *  the silence check below decides when to give up instead. */
export const POOL_MAX_WAIT = 24 * 60 * 60 * 1000;

type Options = {
  onDone: () => void; // everything the relay has was sent
  onFail: () => void; // the relay never answered, or stopped part-way
  onRetry: () => void; // time to subscribe again after a failure
  silenceMs?: number; // this long with nothing arriving counts as a failure
  retryMs?: number;
};

/** Pass `oneose` and `onclose` to subscribeMany, call `heard` on every event
 *  and `dispose` on cleanup. */
export function trackLoad({
  onDone,
  onFail,
  onRetry,
  silenceMs = 15_000,
  retryMs = 10_000,
}: Options) {
  let state: "loading" | "done" | "failed" | "disposed" = "loading";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const retry = () => {
    if (state !== "failed") return;
    clearTimeout(timer);
    onRetry();
  };
  const fail = () => {
    if (state !== "loading") return;
    state = "failed";
    clearTimeout(timer);
    onFail();
    timer = setTimeout(retry, retryMs);
    globalThis.addEventListener?.("online", retry);
  };
  const heard = () => {
    if (state !== "loading") return;
    clearTimeout(timer);
    timer = setTimeout(fail, silenceMs);
  };
  heard();

  return {
    heard,
    oneose() {
      // On a failure the close follows in the same tick: look after it.
      queueMicrotask(() => {
        if (state !== "loading") return;
        state = "done";
        clearTimeout(timer);
        onDone();
      });
    },
    // A drop after the load finished loses nothing already on screen.
    onclose: fail,
    dispose() {
      state = "disposed";
      clearTimeout(timer);
      globalThis.removeEventListener?.("online", retry);
    },
  };
}
