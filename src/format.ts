import type { ColumnInfo, QueryResponse, QueryStatus } from "./types";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatCell(value: unknown, format: string): string {
  if (value === null || value === undefined) return "—";
  switch (format) {
    case "currency": {
      const number = Number(value);
      return Number.isFinite(number) ? currency.format(number) : String(value);
    }
    case "percentage": {
      const number = Number(value);
      return Number.isFinite(number) ? `${decimal.format(number)}%` : String(value);
    }
    case "number": {
      const number = Number(value);
      return Number.isFinite(number) ? decimal.format(number) : String(value);
    }
    case "boolean":
      return value ? "Yes" : "No";
    case "date": {
      const text = String(value);
      const date = new Date(`${text.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(date.getTime())) return text;
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    }
    case "datetime": {
      const date = new Date(String(value));
      if (Number.isNaN(date.getTime())) return String(value);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    }
    default:
      return String(value);
  }
}

export function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value < 1) return "<1 ms";
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)} s`;
}

export function formatTime(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function shortId(value: string, size = 8): string {
  if (value.length <= size * 2 + 1) return value;
  return `${value.slice(0, size)}…${value.slice(-4)}`;
}

export function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export interface StatusMeta {
  label: string;
  tone: "success" | "warning" | "danger" | "info" | "muted";
}

export function statusMeta(status: QueryStatus): StatusMeta {
  switch (status) {
    case "success":
      return { label: "Answer ready", tone: "success" };
    case "clarification_needed":
      return { label: "Clarification needed", tone: "warning" };
    case "blocked":
      return { label: "Blocked by guardrail", tone: "danger" };
    case "accepted":
      return { label: "Accepted", tone: "info" };
    default:
      return { label: "Request failed", tone: "danger" };
  }
}

export function typeIconName(type: string): "number" | "date" | "boolean" | "text" {
  const lowered = type.toLowerCase();
  if (/(int|numeric|decimal|float|double|real|money)/.test(lowered)) return "number";
  if (/(date|time)/.test(lowered)) return "date";
  if (/bool/.test(lowered)) return "boolean";
  return "text";
}

export function columnTitle(column: ColumnInfo): string {
  return column.name === column.label ? column.name : `${column.label} · ${column.name}`;
}

export interface DerivedChart {
  x: string;
  y: string;
  points: { label: string; value: number }[];
}

export function deriveChart(response: QueryResponse): DerivedChart | null {
  if (response.chart) {
    const series = response.chart.series[0];
    if (!series || series.data.length === 0) return null;
    return {
      x: response.chart.x,
      y: response.chart.y,
      points: series.data.map((point) => ({ label: point.label, value: point.value })),
    };
  }
  const numeric = response.columns.find((column) =>
    ["number", "currency", "percentage"].includes(column.format),
  );
  const category = response.columns.find(
    (column) => !["number", "currency", "percentage"].includes(column.format),
  );
  if (!numeric || !category) return null;
  const buckets = new Map<string, number>();
  for (const row of response.data) {
    const value = row[numeric.name];
    const label = row[category.name];
    if (value === null || value === undefined || label === null) continue;
    const number = Number(value);
    if (!Number.isFinite(number)) continue;
    const key = String(label);
    buckets.set(key, (buckets.get(key) ?? 0) + number);
  }
  const points = [...buckets.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 20);
  if (!points.length) return null;
  return { x: category.label, y: numeric.label, points };
}

export function normalizeTableRows(response: QueryResponse): unknown[][] {
  return response.data.map((row) => response.columns.map((column) => row[column.name]));
}
