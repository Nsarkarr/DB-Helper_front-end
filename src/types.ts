export type QueryStatus =
  | "success"
  | "clarification_needed"
  | "blocked"
  | "error"
  | "accepted";

export type Confidence = "high" | "medium" | "low";
export type EvaluationStatus = "passed" | "failed" | "uncertain" | "skipped";

export interface ColumnInfo {
  name: string;
  label: string;
  type: string;
  format: string;
  nullable: boolean;
}

export interface EvaluationCheck {
  name: string;
  status: "pass" | "fail" | "warn" | "skipped";
  detail: string;
}

export interface Evaluation {
  status: EvaluationStatus;
  confidence: Confidence;
  checks: EvaluationCheck[];
  summary: string;
}

export interface Metadata {
  request_id: string;
  executed_at: string;
  total_ms: number;
  execution_ms: number | null;
  llm_ms: number | null;
  model: string | null;
  provider: string | null;
  dataset: string | null;
  generation_attempts: number;
  schema_tables: string[];
  format: "rows" | "table" | "chart";
  rows_scanned: number | null;
  callback_url: string | null;
}

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartData {
  type: "bar";
  x: string;
  y: string;
  series: { name: string; data: ChartPoint[] }[];
}

export interface QueryResponse {
  status: QueryStatus;
  request_id: string;
  session_id: string | null;
  question: string;
  answer_summary: string;
  data: Record<string, unknown>[];
  columns: ColumnInfo[];
  row_count: number;
  truncated: boolean;
  evaluation: Evaluation | null;
  sql: string | null;
  clarification: { message: string; missing: string[] } | null;
  blocked: { rule: string; message: string } | null;
  error: { code: string; message: string; retryable: boolean } | null;
  chart: ChartData | null;
  table: { columns: string[]; rows: unknown[][] } | null;
  metadata: Metadata;
}

export interface HealthComponent {
  status: "ok" | "degraded" | "down";
  detail: string;
  latency_ms: number | null;
}

export interface HealthResponse {
  status: "ok" | "degraded" | "down";
  service: HealthComponent;
  database: HealthComponent;
  llm: HealthComponent;
  model: string | null;
  provider: string | null;
  version: string;
  timestamp: string;
}

export interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  primary_key: boolean;
  foreign_key: string | null;
  description: string;
  sensitive: boolean;
  sample_values: string[];
  format: string;
  label: string;
}

export interface SchemaTable {
  name: string;
  description: string;
  row_estimate: number | null;
  columns: SchemaColumn[];
}

export interface DatasetSchema {
  id: string;
  description: string;
  schema_name: string;
  tables: SchemaTable[];
  refreshed_at: string | null;
}

export interface SchemaResponse {
  default_dataset: string;
  datasets: DatasetSchema[];
}

export interface QueryOptions {
  includeSql: boolean;
  format: "rows" | "table" | "chart";
  maxRows?: number;
}

export type UserRole = "admin" | "user";

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  username: string;
  role: UserRole;
}

export interface UserRecord {
  id: number;
  username: string;
  role: UserRole;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface UsersResponse {
  users: UserRecord[];
}

export interface AdminConfig {
  database_url_masked: string;
  database_url_source: "ui" | "env";
  admin_write_enabled: boolean;
  app_database_url_masked: string | null;
  app_database_source: "env" | "shared";
}

export interface DiscoveredSchema {
  schema_name: string;
  table_count: number;
  dataset_id: string;
  already_active: boolean;
}

export interface TestDatabaseResponse {
  ok: boolean;
  detail: string;
  database_name: string | null;
  schemas: DiscoveredSchema[];
}

export interface UpdateDatabaseUrlResponse {
  database_url_masked: string;
  reconnected: boolean;
  datasets_refreshed: string[];
  discovered_schemas: DiscoveredSchema[];
}

export interface HiddenColumnItem {
  dataset: string;
  table_name: string;
  column_name: string;
}

export interface HiddenColumnsResponse {
  items: HiddenColumnItem[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  question?: string;
  response?: QueryResponse;
  error?: string;
  createdAt: number;
}
