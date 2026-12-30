import type {
  HealthResponse,
  QueryOptions,
  QueryResponse,
  SchemaResponse,
} from "./types";

const STORAGE_BASE = "ttq.apiBase";
const STORAGE_KEY = "ttq.apiKey";
const STORAGE_SESSION = "ttq.sessionId";
const STORAGE_MESSAGES = "ttq.messages";

export interface ClientConfig {
  apiBase: string;
  apiKey: string;
}

const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const envKey = (import.meta.env.VITE_API_KEY as string | undefined) ?? "";

export function loadConfig(): ClientConfig {
  return {
    apiBase: localStorage.getItem(STORAGE_BASE) ?? envBase,
    apiKey: localStorage.getItem(STORAGE_KEY) ?? envKey,
  };
}

export function saveConfig(config: ClientConfig): void {
  localStorage.setItem(STORAGE_BASE, config.apiBase.trim());
  localStorage.setItem(STORAGE_KEY, config.apiKey.trim());
}

export function loadSessionId(): string | null {
  return localStorage.getItem(STORAGE_SESSION);
}

export function saveSessionId(sessionId: string | null): void {
  if (sessionId) localStorage.setItem(STORAGE_SESSION, sessionId);
  else localStorage.removeItem(STORAGE_SESSION);
}

export function newSessionId(): string {
  const random = crypto.randomUUID().replace(/-/g, "");
  return `sess_${random.slice(0, 24)}`;
}

export function loadMessages<T>(): T[] {
  try {
    const raw = localStorage.getItem(STORAGE_MESSAGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

export function saveMessages(messages: unknown[]): void {
  try {
    localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(messages.slice(-40)));
  } catch {
    // Ignore storage quota issues.
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function url(base: string, path: string): string {
  const clean = base.replace(/\/+$/, "");
  return clean ? `${clean}${path}` : path;
}

async function request<T>(
  config: ClientConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (config.apiKey) headers.set("Authorization", `Bearer ${config.apiKey}`);
  let response: Response;
  try {
    response = await fetch(url(config.apiBase, path), { ...init, headers });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : "Network request failed",
      0,
      "network_error",
    );
  }
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(
      `The server returned an unreadable response (HTTP ${response.status}).`,
      response.status,
      "invalid_response",
    );
  }
  if (!response.ok) {
    const body = payload as { error?: { message?: string; code?: string }; detail?: string };
    throw new ApiError(
      body?.error?.message ?? body?.detail ?? `Request failed with HTTP ${response.status}.`,
      response.status,
      body?.error?.code,
    );
  }
  return payload as T;
}

export async function fetchHealth(config: ClientConfig): Promise<HealthResponse> {
  return request<HealthResponse>(config, "/health");
}

export async function fetchSchema(config: ClientConfig): Promise<SchemaResponse> {
  return request<SchemaResponse>(config, "/v1/schema");
}

export async function refreshSchema(config: ClientConfig): Promise<SchemaResponse> {
  await request(config, "/v1/schema/refresh", { method: "POST" });
  return fetchSchema(config);
}

export async function runQuery(
  config: ClientConfig,
  question: string,
  sessionId: string,
  dataset: string | null,
  options: QueryOptions,
): Promise<QueryResponse> {
  const body: Record<string, unknown> = {
    question,
    session_id: sessionId,
    include_sql: options.includeSql,
    format: options.format,
  };
  if (dataset) body.dataset = dataset;
  if (options.maxRows) body.max_rows = options.maxRows;

  // Query responses are a consistent envelope even for 4xx statuses, so we
  // parse the body and let the UI render blocked/error states.
  const headers = new Headers({ "Content-Type": "application/json" });
  if (config.apiKey) headers.set("Authorization", `Bearer ${config.apiKey}`);
  let response: Response;
  try {
    response = await fetch(url(config.apiBase, "/v1/query"), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : "Network request failed",
      0,
      "network_error",
    );
  }
  const text = await response.text();
  try {
    const payload = JSON.parse(text) as QueryResponse;
    if (payload && typeof payload === "object" && "status" in payload) {
      return payload;
    }
  } catch {
    // fall through to a typed error
  }
  throw new ApiError(
    `The service returned an unexpected response (HTTP ${response.status}).`,
    response.status,
    "invalid_response",
  );
}

export async function clearSession(
  config: ClientConfig,
  sessionId: string,
): Promise<void> {
  await request(config, `/v1/session/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}
