import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Terminal, Wifi, WifiOff } from "lucide-react";
import { getSession, listSessions } from "../api";
import { AppShell } from "../components/AppShell";
import type { ThemeMode } from "../hooks/useTheme";
import type { SessionDetailResponse, SessionSummary } from "../types";

interface CandidateProps {
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
}

function formatRelativeSeconds(iso: string | null): string {
  if (!iso) return "Waiting for first checkpoint";
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return `Last checkpoint synced ${diffSec}s ago`;
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `Last checkpoint synced ${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return `Last checkpoint synced ${hrs}h ago`;
}

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code
        key={idx}
        className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[12.5px] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

function getRepoDir(repoUrl: string): string {
  const parts = repoUrl.replace(/\.git$/, "").split("/");
  return parts[parts.length - 1] || "starter-task";
}

export function Candidate({ themeMode, onThemeChange }: CandidateProps) {
  const { sessionId = "demo-session-1" } = useParams<{ sessionId: string }>();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [detail, setDetail] = useState<SessionDetailResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [platform, setPlatform] = useState<"posix" | "windows">(() =>
    typeof navigator !== "undefined" && /windows/i.test(navigator.userAgent)
      ? "windows"
      : "posix",
  );
  const [, setTick] = useState(0);

  const fetchStatus = useCallback(async () => {
    try {
      const [list, data] = await Promise.all([listSessions(), getSession(sessionId)]);
      setSessions(list);
      setDetail(data);
    } catch {
      // keep previous state during transient polling failure
    }
  }, [sessionId]);

  useEffect(() => {
    void fetchStatus();
    const poll = window.setInterval(() => void fetchStatus(), 3500);
    const tick = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [fetchStatus]);

  const copyCommand = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const repoUrl =
    detail?.session.repo_url ??
    "https://github.com/AmanKadam-16/oculus-task-fastapi-validation.git";
  const repoWebUrl = repoUrl.replace(/\.git$/, "");
  const repoDir = getRepoDir(repoUrl);
  const launcher = platform === "windows" ? "interview.cmd" : "./interview.sh";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const isLocalDefault =
    !origin ||
    origin === "http://127.0.0.1:8080" ||
    origin === "http://localhost:8080" ||
    origin === "http://localhost:5173" ||
    origin === "http://127.0.0.1:5173";
  const serverFlag = isLocalDefault ? "" : ` --server ${origin}`;
  const cliCommand = `git clone ${repoUrl} && cd ${repoDir} && ${launcher} ${sessionId}${serverFlag} agy`;
  const watchCommand = `${launcher} ${sessionId}${serverFlag} --watch`;
  const connected = Boolean(detail && detail.checkpoints.length > 0);

  return (
    <AppShell
      sessions={sessions}
      activeSessionId={sessionId}
      themeMode={themeMode}
      onThemeChange={onThemeChange}
      hideSidebar
      topBarContent={
        <div className="flex items-center gap-2 text-[13px]">
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {sessionId}
          </span>
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            Candidate Brief
          </span>
        </div>
      }
      statusLeft={
        <span
          className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-medium ${
            connected
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          }`}
        >
          {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {connected
            ? `Bridge Connected • ${formatRelativeSeconds(detail?.last_checkpoint_at ?? null)}`
            : "Waiting for local bridge"}
        </span>
      }
    >
      {/* 2-Column Document + Properties Inspector layout (matches Multica.ai screenshot 3) */}
      <div className="grid min-h-full lg:grid-cols-[1fr_290px]">
        <article className="mx-auto w-full max-w-3xl px-6 py-10 lg:px-12">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-zinc-900 dark:text-zinc-50">
            {detail?.session.task_title ?? "Loading problem statement..."}
          </h1>

          <p className="mt-4 text-[14.5px] leading-relaxed text-zinc-700 dark:text-zinc-300">
            {detail?.session.task_description
              ? renderInlineCode(detail.session.task_description)
              : "Please wait while we fetch your coding task brief."}
          </p>

          <hr className="my-8 border-[#EBEBED] dark:border-[#26262A]" />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Start in one command
            </h2>
            <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-zinc-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setPlatform("posix")}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                  platform === "posix"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                }`}
              >
                macOS / Linux
              </button>
              <button
                type="button"
                onClick={() => setPlatform("windows")}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                  platform === "windows"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                }`}
              >
                Windows
              </button>
            </div>
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-400">
            Run the bundled{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[12px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              interview-bridge
            </code>{" "}
            wrapper in your terminal alongside your preferred CLI coding agent or GUI IDE.
          </p>

          <div className="mt-5 space-y-4">
            <CommandBlock
              label="CLI Agent Mode (Antigravity agy, Claude, Codex, Bash)"
              command={cliCommand}
              copied={copiedKey === "cli"}
              onCopy={() => void copyCommand("cli", cliCommand)}
            />
            <CommandBlock
              label="GUI IDE Watch Mode (Cursor, Antigravity, VS Code)"
              command={watchCommand}
              copied={copiedKey === "watch"}
              onCopy={() => void copyCommand("watch", watchCommand)}
            />
          </div>

          <div className="mt-8 rounded-xl border border-[#EBEBED] bg-[#FAFAFA] p-4 text-[13px] text-zinc-600 dark:border-[#26262A] dark:bg-[#18181D] dark:text-zinc-400">
            <p className="font-medium text-zinc-900 dark:text-zinc-100">
              What gets synced automatically?
            </p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-[12.5px]">
              <li>Terminal activity and agent outputs (ANSI-stripped in memory)</li>
              <li>
                <code className="font-mono text-[11.5px]">git diff</code> snapshots when files change
              </li>
              <li>Test command results when pytest, npm test, or go test finishes</li>
            </ul>
          </div>
        </article>

        {/* Right Properties Inspector (matches Multica.ai screenshot 3) */}
        <aside className="border-t border-[#EBEBED] bg-[#FCFCFD] p-5 lg:border-l lg:border-t-0 dark:border-[#26262A] dark:bg-[#111114]">
          <h2 className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">
            Properties
          </h2>

          <dl className="mt-4 space-y-4 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-zinc-500 dark:text-zinc-400">Bridge</dt>
              <dd>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    connected
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      connected ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {connected ? "Connected" : "Waiting"}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-zinc-500 dark:text-zinc-400">Status</dt>
              <dd className="font-medium capitalize text-zinc-800 dark:text-zinc-200">
                {detail?.session.status ?? "loading"}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-zinc-500 dark:text-zinc-400">Checkpoints</dt>
              <dd className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                {detail?.checkpoints.length ?? 0}
              </dd>
            </div>

            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Last Sync</dt>
              <dd className="mt-1 text-[12px] font-medium text-zinc-800 dark:text-zinc-200">
                {formatRelativeSeconds(detail?.last_checkpoint_at ?? null)}
              </dd>
            </div>

            <div className="border-t border-[#EBEBED] pt-4 dark:border-[#26262A]">
              <dt className="text-zinc-500 dark:text-zinc-400">Starter Repo</dt>
              <dd className="mt-1.5">
                <a
                  href={repoWebUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-1.5 break-all font-mono text-[11px] text-sky-700 hover:underline dark:text-sky-400"
                >
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{repoWebUrl}</span>
                </a>
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </AppShell>
  );
}

function CommandBlock({
  label,
  command,
  copied,
  onCopy,
}: {
  label: string;
  command: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#EBEBED] bg-white shadow-card dark:border-[#26262A] dark:bg-[#18181D]">
      <div className="flex items-center justify-between border-b border-[#EBEBED] bg-[#FAFAFA] px-3.5 py-2 dark:border-[#26262A] dark:bg-[#111114]">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-600 dark:text-zinc-400">
          <Terminal className="h-3.5 w-3.5" />
          {label}
        </span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[12px] text-zinc-800 dark:text-zinc-200">
        {command}
      </pre>
    </div>
  );
}
