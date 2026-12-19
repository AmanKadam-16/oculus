import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ClipboardCheck,
  Code2,
  Home,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Sparkles,
  Sun,
} from "lucide-react";
import type { SessionSummary } from "../types";
import type { ThemeMode } from "../hooks/useTheme";

interface AppShellProps {
  sessions: SessionSummary[];
  activeSessionId?: string;
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onOpenNewSession?: () => void;
  topBarContent?: ReactNode;
  statusLeft?: ReactNode;
  statusRight?: ReactNode;
  children: ReactNode;
  hideSidebar?: boolean;
}

export function AppShell({
  sessions,
  activeSessionId,
  themeMode,
  onThemeChange,
  onOpenNewSession,
  topBarContent,
  statusLeft,
  statusRight,
  children,
  hideSidebar = false,
}: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(!hideSidebar);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const isHome = location.pathname === "/";
  const isInterviewer = location.pathname.startsWith("/interviewer/");
  const isCandidate = location.pathname.startsWith("/candidate/");
  const resolvedSessionId = activeSessionId ?? sessions[0]?.id ?? "demo-session-1";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-zinc-900 dark:bg-[#141416] dark:text-zinc-100">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Far-left slim icon rail (Multica.ai exact style) */}
        <aside className="flex w-[56px] shrink-0 flex-col items-center border-r border-[#EBEBED] bg-[#FAFAFA] py-2.5 dark:border-[#26262A] dark:bg-[#0E0E10]">
          <Link
            to="/"
            title="SignalLoop Workspace"
            className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[13px] font-semibold text-zinc-900 shadow-card transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          >
            S
          </Link>

          <button
            type="button"
            onClick={() => (onOpenNewSession ? onOpenNewSession() : navigate("/"))}
            title="New interview session"
            className="mb-3 flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Plus className="h-4 w-4" />
          </button>

          <nav className="flex flex-1 flex-col items-center gap-1.5" aria-label="Primary">
            <RailLink
              to="/"
              icon={<Home className="h-4 w-4" />}
              label="Home"
              active={isHome}
            />
            <RailLink
              to={`/interviewer/${resolvedSessionId}`}
              icon={<Radio className="h-4 w-4" />}
              label="Live"
              active={isInterviewer && !location.search.includes("tab=scorecard")}
            />
            <RailLink
              to={`/interviewer/${resolvedSessionId}?tab=scorecard`}
              icon={<ClipboardCheck className="h-4 w-4" />}
              label="Score"
              active={isInterviewer && location.search.includes("tab=scorecard")}
            />
            <RailLink
              to={`/candidate/${resolvedSessionId}`}
              icon={<Code2 className="h-4 w-4" />}
              label="Task"
              active={isCandidate}
            />
          </nav>

          {/* Appearance switcher popover (matches Multica screenshot 1) */}
          <div className="relative mt-auto">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              title="Appearance"
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Palette className="h-4 w-4" />
            </button>
            {themeMenuOpen ? (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setThemeMenuOpen(false)}
                />
                <div className="absolute bottom-0 left-12 z-40 w-60 rounded-xl border border-[#EBEBED] bg-white p-3 shadow-xl dark:border-[#2C2C31] dark:bg-[#1A1A1E]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100">
                      Appearance
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                      Local only
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                    {(
                      [
                        { id: "light", label: "Light", Icon: Sun },
                        { id: "dark", label: "Dark", Icon: Moon },
                        { id: "system", label: "System", Icon: Monitor },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = themeMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onThemeChange(id);
                            setThemeMenuOpen(false);
                          }}
                          className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition ${
                            active
                              ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </aside>

        {/* Contextual Secondary Sidebar */}
        {sidebarOpen ? (
          <aside className="hidden w-[236px] shrink-0 flex-col border-r border-[#EBEBED] bg-[#FCFCFD] md:flex dark:border-[#26262A] dark:bg-[#111114]">
            <div className="flex h-12 items-center justify-between border-b border-[#EBEBED] px-4 dark:border-[#26262A]">
              <span className="text-[14px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Interviews
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => (onOpenNewSession ? onOpenNewSession() : navigate("/"))}
                  className="rounded p-1 text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  title="Create session"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="rounded p-1 text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  title="Collapse sidebar"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 py-3">
              <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Sessions
              </p>
              <div className="space-y-0.5">
                {sessions.length === 0 ? (
                  <p className="px-2 py-2 text-[12px] text-zinc-400">
                    No sessions yet
                  </p>
                ) : (
                  sessions.map((s) => {
                    const selected = activeSessionId === s.id;
                    const target = isCandidate
                      ? `/candidate/${s.id}`
                      : `/interviewer/${s.id}`;
                    return (
                      <Link
                        key={s.id}
                        to={target}
                        className={`group flex flex-col gap-0.5 rounded-md px-2 py-2 text-left transition ${
                          selected
                            ? "bg-[#EFEFF1] text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-100"
                            : "text-zinc-600 hover:bg-zinc-100/90 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-100"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              s.status === "active"
                                ? "bg-emerald-500"
                                : "bg-zinc-400 dark:bg-zinc-500"
                            }`}
                          />
                          <span className="truncate text-[13px] font-medium leading-tight">
                            {s.task_title}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pl-3.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                          <span className="font-mono">{s.id}</span>
                          <span>
                            {s.checkpoint_count} ckpt{s.checkpoint_count === 1 ? "" : "s"}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>

              <div className="mt-5 border-t border-[#EBEBED] pt-4 dark:border-[#26262A]">
                <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Views
                </p>
                <div className="space-y-0.5">
                  <Link
                    to="/"
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition ${
                      isHome
                        ? "bg-[#EFEFF1] font-medium text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-100"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-100"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Presets & Creator</span>
                  </Link>
                  <Link
                    to={`/interviewer/${resolvedSessionId}`}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition ${
                      isInterviewer
                        ? "bg-[#EFEFF1] font-medium text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-100"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-100"
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>Interviewer Cockpit</span>
                  </Link>
                  <Link
                    to={`/candidate/${resolvedSessionId}`}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition ${
                      isCandidate
                        ? "bg-[#EFEFF1] font-medium text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-100"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-100"
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Candidate Link</span>
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        ) : null}

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#141416]">
          <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#EBEBED] bg-white px-4 dark:border-[#26262A] dark:bg-[#141416]">
            <div className="flex min-w-0 items-center gap-2.5">
              {!sidebarOpen ? (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="hidden rounded p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 md:inline-flex dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  title="Expand sidebar"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              ) : null}
              {topBarContent}
            </div>
          </header>

          <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>

      {/* Bottom status bar (Multica.ai exact style) */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[#EBEBED] bg-[#FAFAFA] px-3 text-[11px] text-zinc-500 dark:border-[#26262A] dark:bg-[#0E0E10] dark:text-zinc-400">
        <div className="flex items-center gap-2">
          {statusLeft ?? (
            <span className="inline-flex items-center gap-1.5 rounded bg-sky-50 px-2 py-0.5 font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              Local Workspace Ready
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {statusRight ?? (
            <span className="font-mono text-[10.5px] text-zinc-400 dark:text-zinc-500">
              Gemini 4 Neon • Gemini 4 Carbon
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}

function RailLink({
  to,
  icon,
  label,
  active,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={`flex w-11 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium transition ${
        active
          ? "bg-[#EAEAEF] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
          : "text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
      }`}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}
