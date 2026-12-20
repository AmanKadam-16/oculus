import { AlertTriangle, CheckCircle2, Clock, Cpu, FileCode2, FileDiff, FlaskConical } from "lucide-react";
import type {
  AggregateFacts,
  CheckpointRecord,
  EventRecord,
  FactsRecord,
} from "../types";

interface FactsPanelProps {
  aggregate: AggregateFacts;
  checkpoints: FactsRecord[];
  checkpointRecords: CheckpointRecord[];
  events: EventRecord[];
  selectedCheckpointId: string | null;
  onSelectCheckpoint: (checkpointId: string | null) => void;
  onSelectEvent?: (eventId: string) => void;
}

function formatShortTime(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function FactsPanel({
  aggregate,
  checkpoints,
  checkpointRecords,
  events,
  selectedCheckpointId,
  onSelectCheckpoint,
  onSelectEvent,
}: FactsPanelProps) {
  const scopedEvents = selectedCheckpointId
    ? events.filter((e) => e.checkpoint_id === selectedCheckpointId)
    : events;

  const activeCheckpointFact = selectedCheckpointId
    ? checkpoints.find((c) => c.checkpoint_id === selectedCheckpointId) ?? null
    : null;

  // Deterministic diff +/- and unique file names computed strictly from parsed events
  let totalAdded = 0;
  let totalRemoved = 0;
  let hasAddedRemovedData = false;
  const touchedFileSet = new Set<string>();

  let promptCount = 0;
  let diffCount = 0;
  let testRunCount = 0;

  for (const evt of scopedEvents) {
    if (evt.type === "prompt") promptCount += 1;
    if (evt.type === "test_run") testRunCount += 1;
    if (evt.type === "file_change") {
      diffCount += 1;
      const pathVal = evt.payload.path ?? evt.payload.file;
      if (typeof pathVal === "string" && pathVal.trim()) {
        touchedFileSet.add(pathVal.trim());
      }
      if (typeof evt.payload.added === "number") {
        totalAdded += evt.payload.added;
        hasAddedRemovedData = true;
      }
      if (typeof evt.payload.removed === "number") {
        totalRemoved += evt.payload.removed;
        hasAddedRemovedData = true;
      }
    }
  }

  const touchedFiles = Array.from(touchedFileSet);
  const displayedTestsRun = activeCheckpointFact
    ? activeCheckpointFact.tests_run
    : aggregate.latest_tests_run;
  const displayedTestsPassed = activeCheckpointFact
    ? activeCheckpointFact.tests_passed
    : aggregate.latest_tests_passed;
  const passRate =
    displayedTestsRun > 0
      ? Math.round((displayedTestsPassed / displayedTestsRun) * 100)
      : 0;

  const displayedLinesFallback = activeCheckpointFact
    ? activeCheckpointFact.lines_changed
    : aggregate.total_lines_changed;

  const isUnverified = activeCheckpointFact
    ? activeCheckpointFact.accepted_without_test
    : aggregate.any_accepted_without_test;

  // Find the first unverified checkpoint's diff event so the interviewer can jump right to it
  const firstUnverifiedCkpt = checkpoints.find((c) => c.accepted_without_test);
  const firstUnverifiedDiffEvent = firstUnverifiedCkpt
    ? events.find(
        (e) =>
          e.checkpoint_id === firstUnverifiedCkpt.checkpoint_id &&
          e.type === "file_change",
      ) ??
      events.find((e) => e.checkpoint_id === firstUnverifiedCkpt.checkpoint_id)
    : null;

  const ckptTimeMap = new Map(checkpointRecords.map((c) => [c.id, c.created_at]));

  const testsTone =
    displayedTestsRun === 0
      ? "text-zinc-500 dark:text-zinc-400"
      : displayedTestsPassed === displayedTestsRun
        ? "text-emerald-600 dark:text-emerald-400"
        : "text-rose-600 dark:text-rose-400";

  return (
    <section className="shrink-0 rounded-xl border border-[#EBEBED] bg-white dark:border-[#26262A] dark:bg-[#16161A]">
      {/* Primary horizontal telemetry bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 px-4 py-2.5">
        {/* Left: Verification Status Signal */}
        <div className="flex items-center gap-2.5">
          {isUnverified ? (
            <button
              type="button"
              onClick={() => {
                if (firstUnverifiedDiffEvent && onSelectEvent) {
                  onSelectEvent(firstUnverifiedDiffEvent.id);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11.5px] font-semibold text-amber-900 transition hover:border-amber-300 hover:bg-amber-100/80 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80"
              title="Candidate accepted code changes without running tests — click to inspect diff"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Unverified Edit</span>
              {firstUnverifiedDiffEvent ? (
                <span className="rounded bg-amber-200/70 px-1 py-0.2 font-mono text-[10px] font-medium text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                  {firstUnverifiedDiffEvent.id}
                </span>
              ) : null}
            </button>
          ) : aggregate.total_checkpoints > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>All Edits Tested</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-zinc-50 px-2.5 py-1 text-[11.5px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Awaiting Checkpoints</span>
            </span>
          )}
        </div>

        {/* Center: Uniform Deterministic KPIs */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {/* Tests */}
          <div className="flex items-center gap-2">
            <FlaskConical className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tests
              </span>
              <span className={`font-mono text-[13px] font-semibold ${testsTone}`}>
                {displayedTestsRun > 0
                  ? `${displayedTestsPassed}/${displayedTestsRun}`
                  : "—"}
              </span>
              <span className="text-[10.5px] text-zinc-400 dark:text-zinc-500">
                {displayedTestsRun > 0 ? `${passRate}%` : "none"}
              </span>
            </div>
          </div>

          <span className="hidden h-4 w-px bg-[#EBEBED] sm:inline-block dark:bg-[#26262A]" />

          {/* Diff (+/- lines) */}
          <div className="flex items-center gap-2">
            <FileDiff className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Diff
              </span>
              {hasAddedRemovedData ? (
                <span className="font-mono text-[12.5px] font-semibold">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    +{totalAdded}
                  </span>
                  <span className="mx-1 text-zinc-300 dark:text-zinc-600">/</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    -{totalRemoved}
                  </span>
                </span>
              ) : (
                <span className="font-mono text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-200">
                  ±{displayedLinesFallback} ln
                </span>
              )}
            </div>
          </div>

          <span className="hidden h-4 w-px bg-[#EBEBED] sm:inline-block dark:bg-[#26262A]" />

          {/* Files Touched */}
          <div className="flex items-center gap-2">
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Files
              </span>
              {touchedFiles.length > 0 ? (
                <div className="flex items-center gap-1">
                  {touchedFiles.slice(0, 3).map((file) => (
                    <span
                      key={file}
                      className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    >
                      {file}
                    </span>
                  ))}
                  {touchedFiles.length > 3 ? (
                    <span className="font-mono text-[10.5px] text-zinc-400">
                      +{touchedFiles.length - 3}
                    </span>
                  ) : null}
                </div>
              ) : (
                <span className="font-mono text-[12px] text-zinc-400">
                  {aggregate.total_files_touched || 0}
                </span>
              )}
            </div>
          </div>

          <span className="hidden h-4 w-px bg-[#EBEBED] xl:inline-block dark:bg-[#26262A]" />

          {/* Activity Ratio */}
          <div className="hidden items-center gap-1.5 font-mono text-[11px] text-zinc-500 xl:flex dark:text-zinc-400">
            <span>
              <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                {promptCount}
              </strong>{" "}
              prompt{promptCount === 1 ? "" : "s"}
            </span>
            <span className="text-zinc-300 dark:text-zinc-600">·</span>
            <span>
              <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                {diffCount}
              </strong>{" "}
              diff{diffCount === 1 ? "" : "s"}
            </span>
            <span className="text-zinc-300 dark:text-zinc-600">·</span>
            <span>
              <strong className="font-semibold text-zinc-800 dark:text-zinc-200">
                {testRunCount}
              </strong>{" "}
              test{testRunCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* Right: Deterministic Python Engine Badge */}
        <span
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
          title="Computed strictly in Python — never generated by the LLM."
        >
          <Cpu className="h-3 w-3" />
          Python Engine
        </span>
      </div>

      {/* Interactive Checkpoint Filter Strip */}
      {checkpoints.length > 0 ? (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[#EBEBED] bg-[#FAFAFA]/80 px-4 py-1.5 dark:border-[#26262A] dark:bg-[#121215]">
          <span className="shrink-0 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Checkpoints
          </span>
          <button
            type="button"
            onClick={() => onSelectCheckpoint(null)}
            className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
              selectedCheckpointId === null
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            All ({checkpoints.length})
          </button>

          {checkpoints.map((f, idx) => {
            const active = selectedCheckpointId === f.checkpoint_id;
            const timeLabel = formatShortTime(ckptTimeMap.get(f.checkpoint_id));
            const statusDot = f.accepted_without_test
              ? "bg-amber-500"
              : f.tests_run > 0 && f.tests_passed === f.tests_run
                ? "bg-emerald-500"
                : f.tests_run > 0
                  ? "bg-rose-500"
                  : "bg-zinc-400";
            const statusText = f.accepted_without_test
              ? "no tests"
              : f.tests_run > 0
                ? `${f.tests_passed}/${f.tests_run}`
                : "0 tests";

            return (
              <button
                key={f.checkpoint_id}
                type="button"
                onClick={() =>
                  onSelectCheckpoint(active ? null : f.checkpoint_id)
                }
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-[#E4E4E7] bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#19191D] dark:text-zinc-300 dark:hover:border-zinc-700"
                }`}
                title={`${f.checkpoint_id} · ±${f.lines_changed} lines · ${f.files_touched} file(s)`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                <span className="font-mono font-semibold">#{idx + 1}</span>
                {timeLabel ? (
                  <span
                    className={
                      active
                        ? "opacity-75"
                        : "text-zinc-400 dark:text-zinc-500"
                    }
                  >
                    {timeLabel}
                  </span>
                ) : null}
                <span
                  className={`font-mono text-[10px] ${
                    active
                      ? "opacity-90"
                      : f.accepted_without_test
                        ? "text-amber-700 dark:text-amber-400"
                        : f.tests_run > 0 && f.tests_passed === f.tests_run
                          ? "text-emerald-700 dark:text-emerald-400"
                          : f.tests_run > 0
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-zinc-400"
                  }`}
                >
                  {statusText}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
