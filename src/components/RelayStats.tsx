import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useKeepOnScreen } from "@/hooks/useKeepOnScreen";
import { usePopover } from "@/hooks/usePopover";
import {
  useRelayStats,
  type RelayStat,
  type RelayStatus,
} from "@/hooks/useRelayStats";

// One quiet chip per relay, for the top nav: a status dot and the host, in the
// nav's own type. It only gets loud (red text and border) when the relay can't
// be reached. Tapping it opens the rest — status, event kind, read, write — in
// plain text, with a button that runs the connection test again.

type Props = {
  urls: readonly string[];
  // The event kind this site reads.
  kind: number;
  className?: string;
};

// Green once the relay has answered, yellow while connecting, red when it
// can't be reached.
function statusDot(s: RelayStatus): string {
  switch (s) {
    case "live":
    case "eose":
      return "bg-emerald-500";
    case "connecting":
      return "bg-yellow-500 animate-pulse";
    case "error":
      return "bg-red-500";
    default:
      return "bg-muted-foreground/50";
  }
}

function statusLabel(s: RelayStatus): string {
  switch (s) {
    case "live":
    case "eose":
      return "online";
    case "connecting":
      return "connecting…";
    case "error":
      return "can't be reached";
    default:
      return "not connected";
  }
}

export default function RelayStats({ urls, kind, className = "" }: Props) {
  const [attempt, setAttempt] = useState(0);
  const stats = useRelayStats(urls, { kinds: [kind], limit: 1 }, attempt);

  return (
    <div className={cn("flex items-center gap-x-3", className)}>
      {urls.map((url) => (
        <RelayChip
          key={url}
          url={url}
          kind={kind}
          stat={stats.get(url)}
          onTest={() => setAttempt((n) => n + 1)}
        />
      ))}
    </div>
  );
}

function RelayChip({
  url,
  kind,
  stat,
  onTest,
}: {
  url: string;
  kind: number;
  stat?: RelayStat;
  onTest: () => void;
}) {
  const { open, toggle, ref } = usePopover<HTMLDivElement>();
  const panelRef = useKeepOnScreen<HTMLDivElement>(open, stat);
  const status = stat?.status ?? "idle";
  const info = stat?.info;
  const domain = url.replace(/^wss?:\/\//, "").split("/")[0];
  const software = info?.software
    ? `${info.software.split("/").pop()}${info.version ? ` ${info.version}` : ""}`
    : "";

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${domain}: ${statusLabel(status)}. Tap for details`}
        className={cn(
          "flex items-center gap-1.5 py-1 rounded font-mono text-[11px] sm:text-[12px] leading-none whitespace-nowrap transition-colors",
          status === "error"
            ? "px-2 border border-red-500/60 text-red-400 hover:text-red-300"
            : "text-muted-foreground hover:text-primary",
        )}
      >
        <span
          aria-hidden="true"
          className={cn("w-1.5 h-1.5 rounded-full shrink-0", statusDot(status))}
        />
        {domain}
        <span className="sr-only">{statusLabel(status)}</span>
        <svg
          className={cn(
            "h-3 w-3 shrink-0 opacity-60 transition-transform",
            open && "rotate-180",
          )}
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
        >
          <path d="M3 5l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`${domain} details`}
          className="absolute z-30 mt-1 left-0 w-[17rem] max-w-[calc(100vw-2rem)] rounded-md border border-border bg-card shadow-lg p-3 font-mono text-[12px]"
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <Detail label="status">{statusLabel(status)}</Detail>
            <Detail label="kind">{kind}</Detail>
            <Detail label="read">yes</Detail>
            <Detail label="write">
              {info?.limitation?.restricted_writes
                ? "approved keys only"
                : "with a Nostr login"}
            </Detail>
            {software && <Detail label="runs">{software}</Detail>}
          </dl>
          <button
            type="button"
            onClick={onTest}
            disabled={status === "connecting"}
            className="mt-3 w-full px-2 py-1 border border-border rounded text-[11px] text-primary hover:border-primary/50 disabled:opacity-50 transition-colors"
          >
            {status === "connecting" ? "testing…" : "test again"}
          </button>
        </div>
      )}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-foreground min-w-0 break-words">{children}</dd>
    </>
  );
}
