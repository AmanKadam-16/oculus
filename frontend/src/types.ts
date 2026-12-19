export type EventType =
  | "prompt"
  | "agent_action"
  | "file_change"
  | "command"
  | "test_run";

export type QuestionStatus = "open" | "asked" | "dismissed";

export type SessionStatus = "active" | "ended";

export type Priority = "high" | "medium" | "low";

export type Decision =
  | "strong_hire"
  | "hire"
  | "lean_no"
  | "no_hire"
  | "needs_followup";

export interface RubricDimension {
  key: string;
  name: string;
  description: string;
  scale_min: number;
  scale_max: number;
}

export interface SessionCreateRequest {
  task_title: string;
  task_description: string;
  repo_url: string;
  rubric?: RubricDimension[];
}

export interface SessionMetadata {
  id: string;
  task_title: string;
  task_description: string;
  repo_url: string;
  rubric: RubricDimension[];
  status: SessionStatus;
  created_at: string;
}

export interface SessionSummary {
  id: string;
  task_title: string;
  repo_url: string;
  status: SessionStatus;
  created_at: string;
  checkpoint_count: number;
  open_question_count: number;
  last_checkpoint_at: string | null;
  has_scorecard: boolean;
}

export interface CheckpointRecord {
  id: string;
  session_id: string;
  raw_transcript: string;
  raw_diff: string;
  created_at: string;
}

export interface EventRecord {
  id: string;
  session_id: string;
  checkpoint_id: string;
  seq: number;
  type: EventType;
  summary: string;
  payload: Record<string, unknown>;
}

export interface FactsRecord {
  checkpoint_id: string;
  session_id: string;
  tests_run: number;
  tests_passed: number;
  lines_changed: number;
  files_touched: number;
  accepted_without_test: boolean;
}

export interface AggregateFacts {
  total_checkpoints: number;
  total_tests_run: number;
  total_tests_passed: number;
  total_lines_changed: number;
  total_files_touched: number;
  any_accepted_without_test: boolean;
  latest_tests_run: number;
  latest_tests_passed: number;
}

export interface QuestionRecord {
  id: string;
  session_id: string;
  checkpoint_id: string;
  text: string;
  reason: string;
  event_ids: string[];
  dimension: string;
  priority: Priority;
  status: QuestionStatus;
  note: string;
}

export interface QuestionUpdateRequest {
  status?: QuestionStatus;
  note?: string;
}

export interface CheckpointCreateRequest {
  raw_transcript: string;
  raw_diff: string;
}

export interface CheckpointResponse {
  checkpoint_id: string;
  events: EventRecord[];
  facts: FactsRecord;
  questions: QuestionRecord[];
  llm_error: string | null;
  retries: number;
}

export interface RubricScoreItem {
  dimension: string;
  score: number;
  rationale: string;
  event_ids: string[];
}

export interface ScorecardDraft {
  scores: RubricScoreItem[];
  summary: string;
  strengths: string[];
  concerns: string[];
}

export interface ScorecardUpdateRequest {
  final: ScorecardDraft;
  decision: Decision | null;
}

export interface ScorecardResponse {
  session_id: string;
  draft: ScorecardDraft | null;
  final: ScorecardDraft | null;
  decision: Decision | null;
  updated_at: string | null;
  llm_error: string | null;
  retries: number;
}

export interface SessionDetailResponse {
  session: SessionMetadata;
  checkpoints: CheckpointRecord[];
  events: EventRecord[];
  facts: FactsRecord[];
  aggregate_facts: AggregateFacts;
  questions: QuestionRecord[];
  last_checkpoint_at: string | null;
  scorecard: ScorecardResponse | null;
}

export interface HealthResponse {
  status: string;
  neon_model: string;
  carbon_model: string;
  gemini_configured: boolean;
}
