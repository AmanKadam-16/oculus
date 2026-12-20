import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Check,
  ClipboardCheck,
  Copy,
  Flag,
  Play,
  Radio,
  RefreshCw,
  X,
} from "lucide-react";
import {
  endSession,
  getSession,
  listSessions,
  postCheckpoint,
  updateQuestion,
  updateScorecard,
} from "../api";
import { AppShell } from "../components/AppShell";
import { FactsPanel } from "../components/FactsPanel";
import { QuestionCard } from "../components/QuestionCard";
import { Scorecard } from "../components/Scorecard";
import { Timeline } from "../components/Timeline";
import { ToastContainer, type ToastItem } from "../components/Toast";
import type { ThemeMode } from "../hooks/useTheme";
import { SAMPLE_SIMULATED_CHECKPOINTS } from "../presets";
import type {
  Decision,
  QuestionStatus,
  ScorecardDraft,
  SessionDetailResponse,
  SessionSummary,
} from "../types";

interface InterviewerProps {
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
}

export function Interviewer({ themeMode, onThemeChange }: InterviewerProps) {
  const { sessionId = "demo-session-1" } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "scorecard" ? "scorecard" : "live";

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [detail, setDetail] = useState<SessionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [savingScorecard, setSavingScorecard] = useState(false);
  const [questionFilter, setQuestionFilter] = useState<QuestionStatus | "all">("all");
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(null);
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);

  // Separate local draft state so auto-polling never clobbers what the interviewer is typing
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingQuestions, setSavingQuestions] = useState<Record<string, boolean>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = String(Date.now() + Math.random());
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const fetchAll = useCallback(
    async (silent = false) => {
      try {
        const [sessionList, sessionDetail] = await Promise.all([
          listSessions(),
          getSession(sessionId),
        ]);
        if (!mountedRef.current) return;
        setSessions(sessionList);
        setDetail(sessionDetail);
        setLastSyncedAt(new Date());
        setDraftNotes((prev) => {
          const next = { ...prev };
          for (const q of sessionDetail.questions) {
            if (next[q.id] === undefined) {
              next[q.id] = q.note;
            }
          }
          return next;
        });
      } catch (err: unknown) {
        if (!silent && mountedRef.current) {
          pushToast({
            variant: "error",
            title: "Unable to load session",
            description: err instanceof Error ? err.message : "Network error",
          });
        }
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [sessionId, pushToast],
  );

  // Initial load & auto-polling every 3.5s
  useEffect(() => {
    setLoading(true);
    setDraftNotes({});
    setSelectedCheckpointId(null);
    setHighlightedEventId(null);
    void fetchAll(false);

    const interval = window.setInterval(() => {
      void fetchAll(true);
    }, 3500);
    return () => window.clearInterval(interval);
  }, [fetchAll]);

  const handleSelectEvent = (eventId: string) => {
    if (activeTab !== "live") {
      setSearchParams({});
    }
    const target = detail?.events.find((e) => e.id === eventId);
    if (
      target &&
      selectedCheckpointId &&
      target.checkpoint_id !== selectedCheckpointId
    ) {
      setSelectedCheckpointId(null);
    }
    setHighlightedEventId(eventId);
  };

  const handleCopyCandidateLink = async () => {
    const url = `${window.location.origin}/candidate/${sessionId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      pushToast({ variant: "success", title: "Candidate link copied" });
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      pushToast({ variant: "info", title: "Candidate URL", description: url });
    }
  };

  const handleSimulateCheckpoint = async () => {
    if (!detail || detail.session.status === "ended") return;
    setSimulating(true);
    const nextIdx =
      detail.checkpoints.length % SAMPLE_SIMULATED_CHECKPOINTS.length;
    const payload = SAMPLE_SIMULATED_CHECKPOINTS[nextIdx];
    try {
      const res = await postCheckpoint(sessionId, payload);
      if (res.llm_error) {
        pushToast({
          variant: "warning",
          title: "Checkpoint synced (facts saved)",
          description: res.llm_error,
        });
      } else {
        pushToast({
          variant: "success",
          title: `Checkpoint ingested (${res.events.length} events)`,
          description: `Generated ${res.questions.length} follow-up question(s).`,
        });
      }
      await fetchAll(true);
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to ingest checkpoint",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleUpdateQuestionStatus = async (
    questionId: string,
    status: QuestionStatus,
  ) => {
    setSavingQuestions((prev) => ({ ...prev, [questionId]: true }));
    try {
      const updated = await updateQuestion(questionId, { status });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((q) => (q.id === updated.id ? updated : q)),
            }
          : prev,
      );
      pushToast({
        variant: "success",
        title: `Question marked ${status}`,
      });
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to update question",
        description: err instanceof Error ? err.message : "Request error",
      });
    } finally {
      setSavingQuestions((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  const handleSaveNote = async (questionId: string) => {
    const note = draftNotes[questionId] ?? "";
    setSavingQuestions((prev) => ({ ...prev, [questionId]: true }));
    try {
      const updated = await updateQuestion(questionId, { note });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((q) => (q.id === updated.id ? updated : q)),
            }
          : prev,
      );
      pushToast({ variant: "success", title: "Note saved" });
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to save note",
        description: err instanceof Error ? err.message : "Request error",
      });
    } finally {
      setSavingQuestions((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  const handleEndSession = async () => {
    setEndingSession(true);
    try {
      const sc = await endSession(sessionId);
      setSearchParams({ tab: "scorecard" });
      if (sc.llm_error) {
        pushToast({
          variant: "warning",
          title: "Session ended (scorecard draft unavailable)",
          description: sc.llm_error,
        });
      } else {
        pushToast({
          variant: "success",
          title: "Scorecard drafted by Gemini 4 Carbon",
          description: sc.retries > 0 ? "Validated after 1 LangGraph retry." : undefined,
        });
      }
      await fetchAll(true);
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to end session",
        description: err instanceof Error ? err.message : "Request error",
      });
    } finally {
      setEndingSession(false);
    }
  };

  const handleSaveScorecardOverride = async (
    finalDraft: ScorecardDraft,
    decision: Decision | null,
  ) => {
    setSavingScorecard(true);
    try {
      const updated = await updateScorecard(sessionId, { final: finalDraft, decision });
      setDetail((prev) => (prev ? { ...prev, scorecard: updated } : prev));
      pushToast({
        variant: "success",
        title: "Scorecard overrides & decision saved",
      });
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to save overrides",
        description: err instanceof Error ? err.message : "Request error",
      });
    } finally {
      setSavingScorecard(false);
    }
  };

  const dimNameMap = new Map(
    (detail?.session.rubric ?? []).map((d) => [d.key, d.name]),
  );

  const ckptIndexMap = new Map(
    (detail?.checkpoints ?? []).map((c, idx) => [c.id, idx + 1]),
  );
  const selectedCkptNumber = selectedCheckpointId
    ? ckptIndexMap.get(selectedCheckpointId)
    : undefined;

  const checkpointScopedQuestions = (detail?.questions ?? []).filter((q) =>
    selectedCheckpointId ? q.checkpoint_id === selectedCheckpointId : true,
  );

  const visibleQuestions = checkpointScopedQuestions.filter((q) =>
    questionFilter === "all" ? true : q.status === questionFilter,
  );

  const nextSampleNumber =
    ((detail?.checkpoints.length ?? 0) % SAMPLE_SIMULATED_CHECKPOINTS.length) + 1;

  return (
    <AppShell
      sessions={sessions}
      activeSessionId={sessionId}
      themeMode={themeMode}
      onThemeChange={onThemeChange}
      onOpenNewSession={() => navigate("/")}
      topBarContent={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {sessionId}
            </span>
            <span className="truncate text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
              {detail?.session.task_title ?? "Loading session..."}
            </span>
            {detail ? (
              <span
                className={`hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${
                  detail.session.status === "active"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    detail.session.status === "active" ? "bg-emerald-500" : "bg-zinc-400"
                  }`}
                />
                {detail.session.status === "active" ? "Live" : "Ended"}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="hidden rounded-lg border border-[#E4E4E7] bg-zinc-50 p-0.5 sm:inline-flex dark:border-zinc-700 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                  activeTab === "live"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                }`}
              >
                <Radio className="h-3 w-3" />
                Live
              </button>
              <button
                type="button"
                onClick={() => setSearchParams({ tab: "scorecard" })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                  activeTab === "scorecard"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                }`}
              >
                <ClipboardCheck className="h-3 w-3" />
                Scorecard
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyCandidateLink}
              className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">Candidate Link</span>
            </button>

            {detail?.session.status === "active" ? (
              <>
                <button
                  type="button"
                  disabled={simulating}
                  onClick={handleSimulateCheckpoint}
                  className="hidden items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 lg:inline-flex dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  title={`Send sample checkpoint #${nextSampleNumber} locally`}
                >
                  <Play className="h-3 w-3" />
                  {simulating ? "Sending..." : `Simulate #${nextSampleNumber}`}
                </button>
                <button
                  type="button"
                  disabled={endingSession}
                  onClick={handleEndSession}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <Flag className="h-3 w-3" />
                  <span>{endingSession ? "Ending..." : "End Session"}</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
      }
      statusLeft={
        <span className="inline-flex items-center gap-1.5 rounded bg-sky-50 px-2 py-0.5 font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          <RefreshCw className="h-2.5 w-2.5" />
          Auto-polling every 3.5s
          {lastSyncedAt ? ` • ${lastSyncedAt.toLocaleTimeString()}` : ""}
        </span>
      }
    >
      {loading && !detail ? (
        <div className="flex h-64 items-center justify-center text-[13px] text-zinc-400">
          Loading interview cockpit...
        </div>
      ) : !detail ? (
        <div className="p-10 text-center">
          <p className="text-[14px] font-medium text-zinc-800 dark:text-zinc-200">
            Session not found.
          </p>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-3 rounded-lg bg-zinc-900 px-4 py-2 text-[12.5px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Back to Home
          </button>
        </div>
      ) : activeTab === "scorecard" ? (
        <div className="mx-auto max-w-5xl p-5">
          <Scorecard
            rubric={detail.session.rubric}
            scorecard={detail.scorecard}
            saving={savingScorecard}
            endingSession={endingSession}
            onGenerateDraft={handleEndSession}
            onSaveOverride={handleSaveScorecardOverride}
            onSelectEvent={handleSelectEvent}
          />
        </div>
      ) : (
        <div className="flex h-full min-h-[560px] flex-col gap-3.5 p-4">
          <FactsPanel
            aggregate={detail.aggregate_facts}
            checkpoints={detail.facts}
            checkpointRecords={detail.checkpoints}
            events={detail.events}
            selectedCheckpointId={selectedCheckpointId}
            onSelectCheckpoint={setSelectedCheckpointId}
            onSelectEvent={handleSelectEvent}
          />

          <div className="grid min-h-0 flex-1 min-w-0 gap-4 lg:grid-cols-2">
            <Timeline
              events={detail.events}
              checkpoints={detail.checkpoints}
              selectedCheckpointId={selectedCheckpointId}
              onClearCheckpointFilter={() => setSelectedCheckpointId(null)}
              highlightedEventId={highlightedEventId}
              onClearHighlight={() => setHighlightedEventId(null)}
            />

            {/* Suggested Follow-Up Questions Column */}
            <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[#EBEBED] bg-white dark:border-[#26262A] dark:bg-[#16161A]">
              <div className="border-b border-[#EBEBED] px-4 py-3 dark:border-[#26262A]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                      Suggested Follow-Ups
                    </h2>
                    {selectedCheckpointId ? (
                      <button
                        type="button"
                        onClick={() => setSelectedCheckpointId(null)}
                        className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 font-mono text-[10.5px] font-medium text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                        title="Clear checkpoint filter"
                      >
                        <span>Ckpt #{selectedCkptNumber ?? "?"}</span>
                        <X className="h-2.5 w-2.5" />
                      </button>
                    ) : null}
                  </div>
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    {checkpointScopedQuestions.filter((q) => q.status === "open").length} open
                  </span>
                </div>
                <div className="mt-2.5 flex gap-1">
                  {(["all", "open", "asked", "dismissed"] as const).map((st) => {
                    const active = questionFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setQuestionFilter(st)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition ${
                          active
                            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80 dark:bg-zinc-800/70 dark:text-zinc-400"
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                {visibleQuestions.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E4E4E7] p-6 text-center text-[12px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    No follow-up questions in this view yet.
                  </div>
                ) : (
                  visibleQuestions.map((q) => (
                    <QuestionCard
                      key={q.id}
                      question={q}
                      dimensionLabel={dimNameMap.get(q.dimension) ?? q.dimension}
                      draftNote={draftNotes[q.id] ?? q.note}
                      saving={Boolean(savingQuestions[q.id])}
                      onDraftNoteChange={(id, val) =>
                        setDraftNotes((prev) => ({ ...prev, [id]: val }))
                      }
                      onUpdateStatus={handleUpdateQuestionStatus}
                      onSaveNote={handleSaveNote}
                      onSelectEvent={handleSelectEvent}
                    />
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </AppShell>
  );
}
