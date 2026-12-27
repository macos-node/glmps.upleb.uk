// Tells a finished load from a failed one. nostr-tools' pool reports a relay
// it can't reach as EOSE followed at once by a close, so EOSE alone would make
// a dead relay look like an empty catalogue.

type Options = {
  onDone: () => void; // everything the relay has was sent
  onFail: () => void; // the relay never answered, or dropped part-way
  onRetry: () => void; // time to subscribe again after a failure
  retryMs?: number;
};

/** Pass `oneose` and `onclose` to subscribeMany; call `dispose` on cleanup. */
export function trackLoad({ onDone, onFail, onRetry, retryMs = 10_000 }: Options) {
  let closed = false;
  let done = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const retry = () => {
    if (disposed || timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    onRetry();
  };

  return {
    oneose() {
      // On a failure the close follows in the same tick: look after it.
      queueMicrotask(() => {
        if (closed || done || disposed) return;
        done = true;
        onDone();
      });
    },
    onclose() {
      if (closed) return;
      closed = true;
      // A drop after the load finished loses nothing already on screen.
      if (done || disposed) return;
      onFail();
      timer = setTimeout(retry, retryMs);
      globalThis.addEventListener?.("online", retry);
    },
    dispose() {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      globalThis.removeEventListener?.("online", retry);
    },
  };
}
