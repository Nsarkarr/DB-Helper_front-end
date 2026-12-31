import type {
  AdminConfig,
  HealthResponse,
  HiddenColumnItem,
  HiddenColumnsResponse,
  LoginResponse,
  QueryOptions,
  QueryResponse,
  SchemaResponse,
  TestDatabaseResponse,
  UpdateDatabaseUrlResponse,
  UserRecord,
  UsersResponse,
} from "./types";

const STORAGE_BASE = "ttq.apiBase";
const STORAGE_TOKEN = "ttq.accessToken";
const STORAGE_USER = "ttq.user";
const STORAGE_SESSION = "ttq.sessionId";
const STORAGE_MESSAGES = "ttq.messages";

export interface ClientConfig {
  apiBase: string;
  /**
   * Legacy API key (SDK/scripts only). The UI never uses it to enter the
   * app — a username/password login session is mandatory.
   */
  apiKey: string;
  accessToken: string;
}

export interface CurrentUser {
  username: string;
  role: "admin" | "user";
}

const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const envKey = (import.meta.env.VITE_API_KEY as string | undefined) ?? "";

function storedToken(): string {
  return localStorage.getItem(STORAGE_TOKEN) ?? "";
}

export function loadConfig(): ClientConfig {
  return {
    apiBase: localStorage.getItem(STORAGE_BASE) ?? envBase,
    apiKey: localStorage.getItem(STORAGE_KEY_PLACEHOLDER) ?? envKey,
    accessToken: storedToken(),
  };
}

const STORAGE_KEY_PLACEHOLDER = "ttq.apiKey";

export function saveConfig(config: ClientConfig): void {
  localStorage.setItem(STORAGE_BASE, config.apiBase.trim());
}

export function saveApiKey(apiKey: string): void {
  localStorage.setItem(STORAGE_KEY_PLACEHOLDER, apiKey.trim());
}

export function saveToken(token: string): void {
  localStorage.setItem(STORAGE_TOKEN, token);
}

export function clearToken(): void {
  localStorage.removeItem(STORAGE_TOKEN);
  localStorage.removeItem(STORAGE_USER);
}

export function loadUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_USER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CurrentUser;
    if (parsed && typeof parsed.username === "string" && parsed.username) {
      return { username: parsed.username, role: parsed.role === "admin" ? "admin" : "user" };
    }
  } catch {
    // fall through
  }
  return null;
}

export function saveUser(user: CurrentUser | null): void {
  if (user) localStorage.setItem(STORAGE_USER, JSON.stringify(user));
  else localStorage.removeItem(STORAGE_USER);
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

function authHeaders(config: ClientConfig): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "application/json");
  const token = config.accessToken || storedToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  // Deliberately NO apiKey fallback: the UI requires a login session token.
  return headers;
}

async function request<T>(
  config: ClientConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = authHeaders(config);
  for (const [key, value] of Object.entries(init.headers ?? {})) {
    headers.set(key, value as string);
  }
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

export async function login(
  config: ClientConfig,
  username: string,
  password: string,
): Promise<LoginResponse> {
  const headers = new Headers({ "Content-Type": "application/json" });
  let response: Response;
  try {
    response = await fetch(url(config.apiBase, "/v1/auth/login"), {
      method: "POST",
      headers,
      body: JSON.stringify({ username, password }),
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : "Network request failed",
      0,
      "network_error",
    );
  }
  const text = await response.text();
  const payload = JSON.parse(text) as LoginResponse & {
    error?: { message?: string; code?: string };
    detail?: string;
  };
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message ?? payload?.detail ?? `Login failed with HTTP ${response.status}.`,
      response.status,
      payload?.error?.code,
    );
  }
  return payload as LoginResponse;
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
  const headers = authHeaders(config);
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

// --------------------------------------------------------------------------
// Admin API
// --------------------------------------------------------------------------

export async function fetchAdminConfig(config: ClientConfig): Promise<AdminConfig> {
  return request<AdminConfig>(config, "/v1/admin/config");
}

export async function testDatabaseUrl(
  config: ClientConfig,
  databaseUrl: string,
): Promise<TestDatabaseResponse> {
  return request<TestDatabaseResponse>(config, "/v1/admin/database/test", {
    method: "POST",
    body: JSON.stringify({ database_url: databaseUrl }),
  });
}

export async function updateDatabaseUrl(
  config: ClientConfig,
  databaseUrl: string,
): Promise<UpdateDatabaseUrlResponse> {
  return request<UpdateDatabaseUrlResponse>(config, "/v1/admin/database/url", {
    method: "POST",
    body: JSON.stringify({ database_url: databaseUrl }),
  });
}

export async function fetchUsers(config: ClientConfig): Promise<UsersResponse> {
  return request<UsersResponse>(config, "/v1/admin/users");
}

export async function createUser(
  config: ClientConfig,
  username: string,
  password: string,
  role: "admin" | "user",
): Promise<UserRecord> {
  return request<UserRecord>(config, "/v1/admin/users", {
    method: "POST",
    body: JSON.stringify({ username, password, role }),
  });
}

export async function updateUser(
  config: ClientConfig,
  userId: number,
  patch: { password?: string; role?: "admin" | "user"; is_active?: boolean },
): Promise<UserRecord> {
  return request<UserRecord>(config, `/v1/admin/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteUser(config: ClientConfig, userId: number): Promise<void> {
  await request(config, `/v1/admin/users/${userId}`, { method: "DELETE" });
}

export async function fetchHiddenColumns(
  config: ClientConfig,
): Promise<HiddenColumnsResponse> {
  return request<HiddenColumnsResponse>(config, "/v1/admin/hidden-columns");
}

export async function addHiddenColumn(
  config: ClientConfig,
  item: HiddenColumnItem,
): Promise<HiddenColumnItem> {
  return request<HiddenColumnItem>(config, "/v1/admin/hidden-columns", {
    method: "POST",
    body: JSON.stringify(item),
  });
}

export async function removeHiddenColumn(
  config: ClientConfig,
  item: HiddenColumnItem,
): Promise<void> {
  await request(config, "/v1/admin/hidden-columns", {
    method: "DELETE",
    body: JSON.stringify(item),
  });
}
