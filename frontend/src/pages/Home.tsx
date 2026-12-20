import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Code2,
  FlaskConical,
  Layers,
  Play,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { createSession, listSessions } from "../api";
import { AppShell } from "../components/AppShell";
import { ToastContainer, type ToastItem } from "../components/Toast";
import type { ThemeMode } from "../hooks/useTheme";
import { DEFAULT_RUBRIC, PROBLEM_PRESETS, type ProblemPreset } from "../presets";
import type { RubricDimension, SessionSummary } from "../types";

interface HomeProps {
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
}

const PRESET_ICONS = [FlaskConical, Clock, Code2, Layers];

export function Home({ themeMode, onThemeChange }: HomeProps) {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [taskTitle, setTaskTitle] = useState(PROBLEM_PRESETS[0].title);
  const [taskDescription, setTaskDescription] = useState(PROBLEM_PRESETS[0].description);
  const [repoUrl, setRepoUrl] = useState(PROBLEM_PRESETS[0].repoUrl);
  const [rubric, setRubric] = useState<RubricDimension[]>(DEFAULT_RUBRIC);

  const pushToast = (toast: Omit<ToastItem, "id">) => {
    const id = String(Date.now() + Math.random());
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  };

  useEffect(() => {
    listSessions()
      .then(setSessions)
      .catch((err: unknown) => {
        pushToast({
          variant: "error",
          title: "Could not load sessions",
          description: err instanceof Error ? err.message : "Backend unavailable",
        });
      });
  }, []);

  const openWithPreset = (preset?: ProblemPreset) => {
    if (preset) {
      setTaskTitle(preset.title);
      setTaskDescription(preset.description);
      setRepoUrl(preset.repoUrl);
    }
    setRubric(DEFAULT_RUBRIC.map((d) => ({ ...d })));
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createSession({
        task_title: taskTitle,
        task_description: taskDescription,
        repo_url: repoUrl,
        rubric,
      });
      setModalOpen(false);
      navigate(`/interviewer/${created.id}`);
    } catch (err: unknown) {
      pushToast({
        variant: "error",
        title: "Failed to create session",
        description: err instanceof Error ? err.message : "Validation error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      sessions={sessions}
      themeMode={themeMode}
      onThemeChange={onThemeChange}
      onOpenNewSession={() => openWithPreset()}
      topBarContent={
        <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
          <Sparkles className="h-4 w-4 text-zinc-400" />
          <span>All interview sessions</span>
        </div>
      }
    >
      {/* Subtle ghost table backdrop matching Multica.ai Autopilot empty-state aesthetic */}
      <div className="relative min-h-full overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 select-none px-8 pt-4 opacity-[0.38] dark:opacity-[0.14]"
        >
          <div className="grid grid-cols-5 border-b border-[#EBEBED] pb-3 text-[11px] font-medium text-zinc-400 dark:border-zinc-800">
            <span>Session</span>
            <span>Problem</span>
            <span>Checkpoints</span>
            <span>Hard Facts</span>
            <span>Status</span>
          </div>
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="grid grid-cols-5 items-center border-b border-[#F3F3F5] py-4 dark:border-zinc-900"
            >
              <div className="h-2.5 w-24 rounded-full bg-zinc-200/70 dark:bg-zinc-800" />
              <div className="h-2.5 w-40 rounded-full bg-zinc-200/60 dark:bg-zinc-800" />
              <div className="h-2.5 w-16 rounded-full bg-zinc-200/50 dark:bg-zinc-800" />
              <div className="h-2.5 w-20 rounded-full bg-zinc-200/50 dark:bg-zinc-800" />
              <div className="h-2.5 w-14 rounded-full bg-zinc-200/60 dark:bg-zinc-800" />
            </div>
          ))}
        </div>

        <div className="relative mx-auto max-w-6xl px-6 py-12 lg:px-10 lg:py-20">
          <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_1.15fr] lg:gap-12">
            {/* Hero Left */}
            <div className="pt-4 lg:pt-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100/90 px-3 py-1 text-[12px] font-medium text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Oculus · Agent-Assisted Interviews
              </span>

              <h1 className="mt-4 text-[34px] font-bold leading-[1.14] tracking-[-0.025em] text-zinc-900 sm:text-[42px] dark:text-zinc-50">
                Evaluate real engineering judgement
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Oculus streams live CLI and IDE checkpoints, computes deterministic hard facts in Python, surfaces evidence-linked follow-ups with Gemini 4 Neon, and drafts rubric scorecards with Gemini 4 Carbon.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openWithPreset()}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-[13px] font-medium text-white shadow-sm transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Plus className="h-4 w-4" />
                  New session
                </button>

                <button
                  type="button"
                  onClick={() => navigate("/interviewer/demo-session-1")}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2.5 text-[13px] font-medium text-zinc-800 shadow-card transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Play className="h-3.5 w-3.5" />
                  Launch Seeded Demo
                </button>
              </div>
            </div>

            {/* Right: 2-Column Preset Grid (matches Multica.ai screenshot 2) */}
            <div>
              <p className="mb-3 text-[12.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Start from a preset
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {PROBLEM_PRESETS.map((preset, idx) => {
                  const Icon = PRESET_ICONS[idx % PRESET_ICONS.length];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => openWithPreset(preset)}
                      className="group flex flex-col items-start rounded-xl border border-[#EBEBED] bg-white p-4 text-left shadow-card transition hover:border-zinc-300 hover:shadow-md dark:border-[#26262A] dark:bg-[#18181D] dark:hover:border-zinc-700"
                    >
                      <div className="flex w-full items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#EBEBED] bg-[#FAFAFA] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[13.5px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                            {preset.title}
                          </h3>
                          <p className="mt-1 text-[12px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {preset.shortDesc}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3.5 flex w-full items-center justify-between border-t border-[#F4F4F5] pt-2.5 text-[11px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
                        <span>{preset.duration}</span>
                        <ArrowRight className="h-3.5 w-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active / Recent Sessions list */}
          {sessions.length > 0 ? (
            <div className="mt-12 rounded-xl border border-[#EBEBED] bg-white/95 shadow-card backdrop-blur dark:border-[#26262A] dark:bg-[#16161A]/95">
              <div className="flex items-center justify-between border-b border-[#EBEBED] px-5 py-3 dark:border-[#26262A]">
                <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                  Recent Sessions
                </h2>
                <span className="text-[11.5px] text-zinc-400">{sessions.length} total</span>
              </div>
              <div className="divide-y divide-[#EBEBED] dark:divide-[#26262A]">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            s.status === "active" ? "bg-emerald-500" : "bg-zinc-400"
                          }`}
                        />
                        <span className="truncate text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100">
                          {s.task_title}
                        </span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                          {s.id}
                        </span>
                      </div>
                      <p className="mt-0.5 pl-4 text-[11.5px] text-zinc-400">
                        {s.checkpoint_count} checkpoints • {s.open_question_count} open follow-ups
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/candidate/${s.id}`)}
                        className="rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px] font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        Candidate Link
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/interviewer/${s.id}`)}
                        className="rounded-md bg-zinc-900 px-2.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        Open Cockpit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Session Creator Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#EBEBED] bg-white shadow-2xl dark:border-[#2C2C31] dark:bg-[#18181D]">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EBEBED] px-6 py-4 dark:border-[#26262A]">
              <div>
                <h2 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100">
                  Create Interview Session
                </h2>
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  The problem statement grounds both Candidate onboarding and Gemini 4 prompts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-6 py-4">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                  Load Preset Template
                </label>
                <select
                  defaultValue={PROBLEM_PRESETS[0].id}
                  onChange={(e) => {
                    const found = PROBLEM_PRESETS.find((p) => p.id === e.target.value);
                    if (found) {
                      setTaskTitle(found.title);
                      setTaskDescription(found.description);
                      setRepoUrl(found.repoUrl);
                    }
                  }}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-100"
                >
                  {PROBLEM_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.title} ({preset.tag})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                  Task Title
                </label>
                <input
                  required
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                  Task Description (Markdown)
                </label>
                <textarea
                  required
                  rows={3}
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-[13px] leading-relaxed text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                  Starter Repository Git URL
                </label>
                <input
                  required
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono text-[12px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300">
                  Rubric Dimensions (1–4 Scale)
                </label>
                <div className="space-y-1.5 rounded-lg border border-[#EBEBED] bg-[#FAFAFA] p-2.5 dark:border-zinc-800 dark:bg-[#111114]">
                  {rubric.map((dim) => (
                    <div key={dim.key} className="grid grid-cols-[155px_1fr] items-baseline gap-2 text-[11.5px]">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {dim.name}
                      </span>
                      <span className="truncate text-zinc-500 dark:text-zinc-400">
                        {dim.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#EBEBED] bg-[#FAFAFA]/80 px-6 py-3.5 dark:border-[#26262A] dark:bg-[#141418]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  {submitting ? "Creating..." : "Create & Open Cockpit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </AppShell>
  );
}
