import { useEffect, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FlaskConical,
  MessageSquare,
  Terminal,
} from "lucide-react";
import type { EventRecord, EventType } from "../types";

interface TimelineProps {
  events: EventRecord[];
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

export function Timeline({ events, highlightedEventId, onClearHighlight }: TimelineProps) {
  const [filter, setFilter] = useState<EventType | "all">("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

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

  const filtered =
    filter === "all" ? events : events.filter((event) => event.type === filter);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[#EBEBED] bg-white dark:border-[#26262A] dark:bg-[#16161A]">
      <div className="border-b border-[#EBEBED] px-4 py-3 dark:border-[#26262A]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
            Event Timeline
          </h2>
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
          filtered.map((evt) => {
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

            return (
              <article
                key={evt.id}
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

                <p className="mt-2 text-[12.5px] leading-snug text-zinc-800 dark:text-zinc-200">
                  {evt.summary}
                </p>

                {isExpanded && rawDetail ? (
                  <pre className="mt-2 max-h-48 max-w-full overflow-auto rounded-md border border-[#EBEBED] bg-white p-2 font-mono text-[10.5px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-[#0E0E10] dark:text-zinc-300">
                    {rawDetail}
                  </pre>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
