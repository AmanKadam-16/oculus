import { Check, CheckCircle2, RotateCcw, Send, XCircle } from "lucide-react";
import type { Priority, QuestionRecord, QuestionStatus } from "../types";

interface QuestionCardProps {
  question: QuestionRecord;
  dimensionLabel: string;
  draftNote: string;
  saving: boolean;
  onDraftNoteChange: (questionId: string, note: string) => void;
  onUpdateStatus: (questionId: string, status: QuestionStatus) => void;
  onSaveNote: (questionId: string) => void;
  onSelectEvent: (eventId: string) => void;
}

const PRIORITY_STYLE: Record<Priority, { label: string; color: string }> = {
  high: { label: "High", color: "text-orange-600 dark:text-orange-400" },
  medium: { label: "Med", color: "text-amber-600 dark:text-amber-400" },
  low: { label: "Low", color: "text-zinc-500 dark:text-zinc-400" },
};

export function QuestionCard({
  question,
  dimensionLabel,
  draftNote,
  saving,
  onDraftNoteChange,
  onUpdateStatus,
  onSaveNote,
  onSelectEvent,
}: QuestionCardProps) {
  const prio = PRIORITY_STYLE[question.priority];
  const noteDirty = draftNote !== question.note;

  return (
    <article
      className={`rounded-lg border p-3.5 shadow-card transition ${
        question.status === "dismissed"
          ? "border-[#EBEBED] bg-zinc-50/70 opacity-75 dark:border-[#26262A] dark:bg-[#18181C]"
          : question.status === "asked"
            ? "border-emerald-200/80 bg-emerald-50/25 dark:border-emerald-900/50 dark:bg-emerald-950/15"
            : "border-[#EBEBED] bg-white dark:border-[#26262A] dark:bg-[#1B1B20]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10.5px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {dimensionLabel}
          </span>
          <span className={`text-[10.5px] font-semibold ${prio.color}`}>
            {prio.label}
          </span>
          {question.status === "asked" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10.5px] font-medium text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Asked
            </span>
          ) : question.status === "dismissed" ? (
            <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10.5px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              Dismissed
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          {question.status !== "asked" ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateStatus(question.id, "asked")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
            >
              <Check className="h-3 w-3" />
              Mark asked
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateStatus(question.id, "open")}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reopen
            </button>
          )}

          {question.status !== "dismissed" ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateStatus(question.id, "dismissed")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <XCircle className="h-3 w-3" />
              Dismiss
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateStatus(question.id, "open")}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <RotateCcw className="h-3 w-3" />
              Restore
            </button>
          )}
        </div>
      </div>

      <p className="mt-2.5 text-[13.5px] font-normal leading-relaxed text-zinc-900 dark:text-zinc-100">
        {question.text}
      </p>

      <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {question.reason}
      </p>

      {/* Clickable event_id citation chips */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[10.5px] text-zinc-400 dark:text-zinc-500">Evidence:</span>
        {question.event_ids.map((eid) => (
          <button
            key={eid}
            type="button"
            onClick={() => onSelectEvent(eid)}
            className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-sky-700 transition hover:border-sky-400 hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:border-sky-600"
            title={`Jump to ${eid} in Timeline`}
          >
            {eid}
          </button>
        ))}
      </div>

      {/* Inline note editor (Multica comment input style) */}
      <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-1.5 focus-within:border-zinc-400 dark:border-zinc-700/80 dark:bg-[#141416] dark:focus-within:border-zinc-500">
        <input
          type="text"
          value={draftNote}
          onChange={(e) => onDraftNoteChange(question.id, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && noteDirty) {
              onSaveNote(question.id);
            }
          }}
          placeholder="Leave an interviewer note..."
          className="min-w-0 flex-1 bg-transparent text-[12px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <button
          type="button"
          disabled={!noteDirty || saving}
          onClick={() => onSaveNote(question.id)}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition ${
            noteDirty
              ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-300 dark:text-zinc-600"
          }`}
          title="Save note"
        >
          <Send className="h-3 w-3" />
        </button>
      </div>
    </article>
  );
}
