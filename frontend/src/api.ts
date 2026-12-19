import type {
  CheckpointCreateRequest,
  CheckpointResponse,
  HealthResponse,
  QuestionRecord,
  QuestionUpdateRequest,
  ScorecardResponse,
  ScorecardUpdateRequest,
  SessionCreateRequest,
  SessionDetailResponse,
  SessionMetadata,
  SessionSummary,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep default message
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health");
}

export function listSessions(): Promise<SessionSummary[]> {
  return requestJson<SessionSummary[]>("/api/sessions");
}

export function createSession(
  payload: SessionCreateRequest,
): Promise<SessionMetadata> {
  return requestJson<SessionMetadata>("/api/sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getSession(sessionId: string): Promise<SessionDetailResponse> {
  return requestJson<SessionDetailResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}`,
  );
}

export function postCheckpoint(
  sessionId: string,
  payload: CheckpointCreateRequest,
): Promise<CheckpointResponse> {
  return requestJson<CheckpointResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/checkpoints`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function updateQuestion(
  questionId: string,
  payload: QuestionUpdateRequest,
): Promise<QuestionRecord> {
  return requestJson<QuestionRecord>(
    `/api/questions/${encodeURIComponent(questionId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function endSession(sessionId: string): Promise<ScorecardResponse> {
  return requestJson<ScorecardResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/end`,
    {
      method: "POST",
    },
  );
}

export function getScorecard(sessionId: string): Promise<ScorecardResponse> {
  return requestJson<ScorecardResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/scorecard`,
  );
}

export function updateScorecard(
  sessionId: string,
  payload: ScorecardUpdateRequest,
): Promise<ScorecardResponse> {
  return requestJson<ScorecardResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/scorecard`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}
