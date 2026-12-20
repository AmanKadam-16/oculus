import { Fragment, useEffect, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FlaskConical,
  MessageSquare,
  Terminal,
  X,
} from "lucide-react";
import type { CheckpointRecord, EventRecord, EventType } from "../types";

interface TimelineProps {
  events: EventRecord[];
  checkpoints?: CheckpointRecord[];
  selectedCheckpointId?: string | null;
  onClearCheckpointFilter?: () => void;
  highlightedEventId: string | null;
  onClearHighlight?: () => void;
}

const TYPE_META: Record<
  EventType,
  { label: string; badgeClass: string; Icon: typeof MessageSquare }
> = {
  prompt: {
    label: "Prompt",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60",
    Icon: MessageSquare,
  },
  agent_action: {
    label: "Agent",
    badgeClass:
      "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60",
    Icon: Bot,
  },
  file_change: {
    label: "Diff",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60",
    Icon: FileDiff,
  },
  command: {
    label: "Cmd",
    badgeClass:
      "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    Icon: Terminal,
  },
  test_run: {
    label: "Test",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60",
    Icon: FlaskConical,
  },
};

const FILTERS: Array<{ id: EventType | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "prompt", label: "Prompt" },
  { id: "agent_action", label: "Agent" },
  { id: "file_change", label: "Diff" },
  { id: "command", label: "Cmd" },
  { id: "test_run", label: "Test" },
];

function formatShortTime(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function Timeline({
  events,
  checkpoints = [],
  selectedCheckpointId = null,
  onClearCheckpointFilter,
  highlightedEventId,
  onClearHighlight,
}: TimelineProps) {
  const [filter, setFilter] = useState<EventType | "all">("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const ckptIndexMap = new Map(checkpoints.map((c, idx) => [c.id, idx + 1]));
  const ckptTimeMap = new Map(checkpoints.map((c) => [c.id, c.created_at]));

  // When a chip jumps to a hidden event, clear the filter so it scrolls cleanly into view.
  useEffect(() => {
    if (!highlightedEventId) return;
    const target = events.find((e) => e.id === highlightedEventId);
    if (target && filter !== "all" && target.type !== filter) {
      setFilter("all");
    }
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-event-id="${highlightedEventId}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setExpandedIds((prev) => ({ ...prev, [highlightedEventId]: true }));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [highlightedEventId, events, filter]);

  const checkpointScoped = selectedCheckpointId
    ? events.filter((event) => event.checkpoint_id === selectedCheckpointId)
    : events;

  const filtered =
    filter === "all"
      ? checkpointScoped
      : checkpointScoped.filter((event) => event.type === filter);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeCkptNumber = selectedCheckpointId
    ? ckptIndexMap.get(selectedCheckpointId)
    : undefined;

  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[#EBEBED] bg-white dark:border-[#26262A] dark:bg-[#16161A]">
      <div className="border-b border-[#EBEBED] px-4 py-3 dark:border-[#26262A]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
              Event Timeline
            </h2>
            {selectedCheckpointId && onClearCheckpointFilter ? (
              <button
                type="button"
                onClick={onClearCheckpointFilter}
                className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 font-mono text-[10.5px] font-medium text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                title="Clear checkpoint filter"
              >
                <span>Ckpt #{activeCkptNumber ?? "?"}</span>
                <X className="h-2.5 w-2.5" />
              </button>
            ) : null}
          </div>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            {filtered.length}
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1">
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFilter(item.id);
                  onClearHighlight?.();
                }}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 dark:bg-zinc-800/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E4E4E7] p-6 text-center text-[12px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            Waiting for bridge checkpoints. No events match this filter yet.
          </div>
        ) : (
          filtered.map((evt, index) => {
            const meta = TYPE_META[evt.type];
            const Icon = meta.Icon;
            const isHighlighted = highlightedEventId === evt.id;
            const isExpanded = Boolean(expandedIds[evt.id]);
            const diffExcerpt =
              typeof evt.payload.diff_excerpt === "string"
                ? evt.payload.diff_excerpt
                : null;
            const rawDetail =
              diffExcerpt ??
              (typeof evt.payload.raw === "string"
                ? evt.payload.raw
                : Object.keys(evt.payload).length > 0
                  ? JSON.stringify(evt.payload, null, 2)
                  : null);

            const prevEvt = index > 0 ? filtered[index - 1] : null;
            const showCheckpointDivider =
              !prevEvt || prevEvt.checkpoint_id !== evt.checkpoint_id;
            const ckptNumber = ckptIndexMap.get(evt.checkpoint_id);
            const ckptTime = formatShortTime(ckptTimeMap.get(evt.checkpoint_id));

            return (
              <Fragment key={evt.id}>
                {showCheckpointDivider ? (
                  <div
                    className={`flex items-center gap-2.5 ${
                      index === 0 ? "pb-0.5" : "pt-2 pb-0.5"
                    }`}
                  >
                    <span className="shrink-0 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      Checkpoint {ckptNumber ? `#${ckptNumber}` : evt.checkpoint_id}
                      {ckptTime ? ` · ${ckptTime}` : ""}
                    </span>
                    <span className="h-px flex-1 bg-[#EBEBED] dark:bg-[#26262A]" />
                  </div>
                ) : null}

                <article
                  data-event-id={evt.id}
                  className={`min-w-0 rounded-lg border p-3 transition ${
                    isHighlighted
                      ? "event-highlight border-sky-400 bg-sky-50/40 dark:border-sky-500 dark:bg-sky-950/30"
                      : "border-[#EBEBED] bg-[#FCFCFD] hover:border-zinc-300 dark:border-[#26262A] dark:bg-[#1B1B20] dark:hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-zinc-900/5 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {evt.id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${meta.badgeClass}`}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      {evt.type === "file_change" &&
                      (typeof evt.payload.added === "number" ||
                        typeof evt.payload.removed === "number") ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold">
                          {typeof evt.payload.added === "number" ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +{evt.payload.added}
                            </span>
                          ) : null}
                          {typeof evt.payload.removed === "number" ? (
                            <span className="text-rose-600 dark:text-rose-400">
                              -{evt.payload.removed}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                    {rawDetail ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(evt.id)}
                        className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <span>{diffExcerpt ? "Diff" : "Payload"}</span>
                      </button>
                    ) : null}
                  </div>

                  <p className="mt-2 text-[12.5px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {evt.summary}
                  </p>

                  {isExpanded && rawDetail ? (
                    diffExcerpt ? (
                      <UnifiedDiffView diff={diffExcerpt} />
                    ) : (
                      <pre className="mt-2 max-h-56 max-w-full overflow-auto rounded-md border border-[#EBEBED] bg-white p-2.5 font-mono text-[10.5px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-[#0E0E10] dark:text-zinc-300">
                        {rawDetail}
                      </pre>
                    )
                  ) : null}
                </article>
              </Fragment>
            );
          })
        )}
      </div>
    </section>
  );
}

function UnifiedDiffView({ diff }: { diff: string }) {
  const lines = diff.replace(/\r\n/g, "\n").split("\n");

  return (
    <div className="mt-2 max-h-64 max-w-full overflow-auto rounded-md border border-[#EBEBED] bg-white font-mono text-[11px] leading-[1.55] dark:border-zinc-800 dark:bg-[#0E0E10]">
      <div className="min-w-max py-1">
        {lines.map((line, idx) => {
          const isHeader =
            line.startsWith("diff --git ") ||
            line.startsWith("index ") ||
            line.startsWith("--- ") ||
            line.startsWith("+++ ");
          const isHunk = line.startsWith("@@");
          const isAdd = !isHeader && line.startsWith("+");
          const isDel = !isHeader && line.startsWith("-");

          if (isHunk) {
            return (
              <div
                key={idx}
                className="flex bg-sky-50/90 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
              >
                <span className="w-6 shrink-0 select-none bg-sky-100/80 text-center text-[10px] text-sky-600 dark:bg-sky-950/70 dark:text-sky-400">
                  @@
                </span>
                <span className="whitespace-pre px-2.5 py-0.5">{line}</span>
              </div>
            );
          }

          if (isHeader) {
            return (
              <div
                key={idx}
                className="flex bg-zinc-50 text-zinc-400 dark:bg-zinc-900/70 dark:text-zinc-500"
              >
                <span className="w-6 shrink-0 select-none" />
                <span className="whitespace-pre px-2.5">{line}</span>
              </div>
            );
          }

          if (isAdd) {
            return (
              <div
                key={idx}
                className="flex bg-[#e6ffec] text-[#116329] dark:bg-emerald-950/55 dark:text-emerald-300"
              >
                <span className="w-6 shrink-0 select-none bg-[#ccffd8] text-center font-semibold text-[#1a7f37] dark:bg-emerald-900/60 dark:text-emerald-300">
                  +
                </span>
                <span className="whitespace-pre px-2.5">{line.slice(1) || " "}</span>
              </div>
            );
          }

          if (isDel) {
            return (
              <div
                key={idx}
                className="flex bg-[#ffebe9] text-[#82071e] dark:bg-rose-950/55 dark:text-rose-300"
              >
                <span className="w-6 shrink-0 select-none bg-[#ffd7d5] text-center font-semibold text-[#cf222e] dark:bg-rose-900/60 dark:text-rose-300">
                  -
                </span>
                <span className="whitespace-pre px-2.5">{line.slice(1) || " "}</span>
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="flex text-zinc-700 dark:text-zinc-300"
            >
              <span className="w-6 shrink-0 select-none text-center text-zinc-300 dark:text-zinc-700">
                {" "}
              </span>
              <span className="whitespace-pre px-2.5">
                {line.startsWith(" ") ? line.slice(1) || " " : line || " "}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
