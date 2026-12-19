import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Save, ShieldCheck, Sparkles } from "lucide-react";
import type {
  Decision,
  RubricDimension,
  ScorecardDraft,
  ScorecardResponse,
} from "../types";

interface ScorecardProps {
  rubric: RubricDimension[];
  scorecard: ScorecardResponse | null;
  saving: boolean;
  endingSession: boolean;
  onGenerateDraft: () => void;
  onSaveOverride: (finalDraft: ScorecardDraft, decision: Decision | null) => void;
  onSelectEvent: (eventId: string) => void;
}

const DECISIONS: Array<{ id: Decision; label: string }> = [
  { id: "strong_hire", label: "Strong Hire" },
  { id: "hire", label: "Hire" },
  { id: "needs_followup", label: "Needs Follow-up" },
  { id: "lean_no", label: "Lean No" },
  { id: "no_hire", label: "No Hire" },
];

export function Scorecard({
  rubric,
  scorecard,
  saving,
  endingSession,
  onGenerateDraft,
  onSaveOverride,
  onSelectEvent,
}: ScorecardProps) {
  const sourceDraft = scorecard?.final ?? scorecard?.draft ?? null;
  const [localDraft, setLocalDraft] = useState<ScorecardDraft | null>(sourceDraft);
  const [localDecision, setLocalDecision] = useState<Decision | null>(
    scorecard?.decision ?? null,
  );
  const [dirty, setDirty] = useState(false);

  // Sync from server only when user has no unsaved edits
  useEffect(() => {
    if (dirty) return;
    setLocalDraft(scorecard?.final ?? scorecard?.draft ?? null);
    setLocalDecision(scorecard?.decision ?? null);
  }, [scorecard, dirty]);

  const updateScoreValue = (dimensionKey: string, score: number) => {
    if (!localDraft) return;
    setDirty(true);
    setLocalDraft({
      ...localDraft,
      scores: localDraft.scores.map((item) =>
        item.dimension === dimensionKey ? { ...item, score } : item,
      ),
    });
  };

  const updateRationale = (dimensionKey: string, rationale: string) => {
    if (!localDraft) return;
    setDirty(true);
    setLocalDraft({
      ...localDraft,
      scores: localDraft.scores.map((item) =>
        item.dimension === dimensionKey ? { ...item, rationale } : item,
      ),
    });
  };

  const handleSave = () => {
    if (!localDraft) return;
    onSaveOverride(localDraft, localDecision);
    setDirty(false);
  };

  if (!localDraft) {
    return (
      <div className="rounded-xl border border-[#EBEBED] bg-white p-8 text-center dark:border-[#26262A] dark:bg-[#16161A]">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
          <Sparkles className="h-5 w-5" />
        </div>
        <h2 className="mt-3 text-[16px] font-semibold text-zinc-900 dark:text-zinc-100">
          No Scorecard Draft Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] text-zinc-500 dark:text-zinc-400">
          End the interview session to run the Scorecard LangGraph pipeline with Gemini 4 Carbon and synthesize evidence-linked rubric ratings.
        </p>
        {scorecard?.llm_error ? (
          <div className="mx-auto mt-4 flex max-w-md items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-[12px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{scorecard.llm_error}</span>
          </div>
        ) : null}
        <button
          type="button"
          disabled={endingSession}
          onClick={onGenerateDraft}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Sparkles className="h-4 w-4" />
          {endingSession ? "Drafting Scorecard..." : "End Session & Draft Scorecard"}
        </button>
      </div>
    );
  }

  const draftByDim = new Map(
    (scorecard?.draft?.scores ?? []).map((item) => [item.dimension, item]),
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#EBEBED] bg-white p-5 shadow-card dark:border-[#26262A] dark:bg-[#16161A]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Evidence-Linked Rubric Draft • Human Decides
            </div>
            <h2 className="mt-2 text-[18px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Post-Session Scorecard
            </h2>
            <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
              {localDraft.summary}
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-[12.5px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : dirty ? "Save Overrides & Decision" : "Saved"}
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Observed Strengths
            </h3>
            <ul className="mt-2 space-y-1 text-[12.5px] text-zinc-700 dark:text-zinc-300">
              {localDraft.strengths.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Areas to Probe / Concerns
            </h3>
            <ul className="mt-2 space-y-1 text-[12.5px] text-zinc-700 dark:text-zinc-300">
              {localDraft.concerns.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Rubric Table with inline score overrides */}
      <div className="overflow-hidden rounded-xl border border-[#EBEBED] bg-white shadow-card dark:border-[#26262A] dark:bg-[#16161A]">
        <div className="border-b border-[#EBEBED] px-5 py-3 dark:border-[#26262A]">
          <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
            Rubric Ratings (1–4 Scale)
          </h3>
        </div>

        <div className="divide-y divide-[#EBEBED] dark:divide-[#26262A]">
          {localDraft.scores.map((item) => {
            const dimMeta = rubric.find((r) => r.key === item.dimension);
            const aiDraftScore = draftByDim.get(item.dimension)?.score;
            const overridden = aiDraftScore !== undefined && aiDraftScore !== item.score;

            return (
              <div key={item.dimension} className="grid gap-4 p-5 lg:grid-cols-[220px_160px_1fr]">
                <div>
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                    {dimMeta?.name ?? item.dimension}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-400">
                    {dimMeta?.description}
                  </p>
                </div>

                <div>
                  <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-zinc-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
                    {[1, 2, 3, 4].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => updateScoreValue(item.dimension, val)}
                        className={`h-8 w-8 rounded-md font-mono text-[12.5px] font-semibold transition ${
                          item.score === val
                            ? "bg-zinc-900 text-white shadow-sm dark:bg-zinc-100 dark:text-zinc-900"
                            : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                  {overridden ? (
                    <p className="mt-1.5 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                      Overridden (AI draft: {aiDraftScore})
                    </p>
                  ) : aiDraftScore !== undefined ? (
                    <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                      Matches AI draft ({aiDraftScore})
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={item.rationale}
                    onChange={(e) => updateRationale(item.dimension, e.target.value)}
                    className="w-full rounded-lg border border-[#E4E4E7] bg-[#FCFCFD] px-3 py-2 text-[12.5px] leading-relaxed text-zinc-800 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-200"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-zinc-400">Cited events:</span>
                    {item.event_ids.map((eid) => (
                      <button
                        key={eid}
                        type="button"
                        onClick={() => onSelectEvent(eid)}
                        className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-sky-700 transition hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-300"
                      >
                        {eid}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Human-only Final Decision */}
      <div className="rounded-xl border border-[#EBEBED] bg-white p-5 shadow-card dark:border-[#26262A] dark:bg-[#16161A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
              Final Human Decision
            </h3>
            <p className="mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              Gemini never recommends hire or no-hire. Record your interviewer decision here.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DECISIONS.map((opt) => {
              const active = localDecision === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDirty(true);
                    setLocalDecision(active ? null : opt.id);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium transition ${
                    active
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-[#E4E4E7] bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
