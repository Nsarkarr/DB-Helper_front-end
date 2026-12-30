import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Code2,
  Database,
  FileJson,
  HelpCircle,
  Info,
  Lock,
  MinusCircle,
  Rows3,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import type { EvaluationCheck, QueryResponse } from "../types";
import {
  deriveChart,
  formatCell,
  formatMs,
  formatTime,
  humanize,
  normalizeTableRows,
  shortId,
  statusMeta,
} from "../format";
import CopyButton from "./CopyButton";

interface Props {
  response: QueryResponse;
}

type View = "table" | "chart" | "json";

function checkIcon(check: EvaluationCheck) {
  switch (check.status) {
    case "pass":
      return <CheckCircle2 size={16} className="tone-success" />;
    case "fail":
      return <XCircle size={16} className="tone-danger" />;
    case "warn":
      return <AlertTriangle size={16} className="tone-warning" />;
    default:
      return <MinusCircle size={16} className="tone-muted" />;
  }
}

function evaluationTone(status?: string): "success" | "warning" | "danger" | "muted" {
  if (status === "passed") return "success";
  if (status === "uncertain") return "warning";
  if (status === "failed") return "danger";
  return "muted";
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone ?? ""}`}>{value}</span>
    </div>
  );
}

export default function ResponseCard({ response }: Props) {
  const meta = statusMeta(response.status);
  const defaultView: View = response.metadata.format === "chart" ? "chart" : "table";
  const [view, setView] = useState<View>(defaultView);
  const [evalOpen, setEvalOpen] = useState(response.evaluation?.status !== "passed");
  const chart = useMemo(() => deriveChart(response), [response]);
  const rows = useMemo(() => normalizeTableRows(response), [response]);

  useEffect(() => {
    setView(
      response.metadata.format === "chart" && chart ? "chart" : "table",
    );
  }, [response.request_id, response.metadata.format, chart]);

  const confidence = response.evaluation?.confidence;
  const verified = response.evaluation?.status === "passed";

  return (
    <article className={`response-card tone-${meta.tone}`}>
      <header className="response-header">
        <div className="response-status">
          <span className={`status-orb tone-${meta.tone}`}>
            {response.status === "success" && <Sparkles size={15} />}
            {response.status === "clarification_needed" && <HelpCircle size={15} />}
            {response.status === "blocked" && <ShieldAlert size={15} />}
            {response.status === "error" && <XCircle size={15} />}
            {response.status === "accepted" && <Clock3 size={15} />}
          </span>
          <div>
            <h3>{meta.label}</h3>
            <p className="response-subline">
              {formatTime(response.metadata.executed_at)} · {shortId(response.request_id, 10)}
              <CopyButton text={response.request_id} label="Copy ID" className="inline-copy" />
            </p>
          </div>
        </div>
        <div className="response-badges">
          {response.evaluation && (
            <span className={`pill tone-${evaluationTone(response.evaluation.status)}`}>
              <ShieldCheck size={13} />
              {verified
                ? "Verified"
                : response.evaluation.status === "skipped"
                  ? "Unverified"
                  : humanize(response.evaluation.status)}
            </span>
          )}
          <span className="pill pill-muted">{formatMs(response.metadata.total_ms)}</span>
        </div>
      </header>

      {response.status === "success" && (
        <>
          <p className="answer-summary">{response.answer_summary}</p>

          <div className="stats-row">
            <Stat
              label="Rows"
              value={`${response.row_count}${response.truncated ? "+" : ""}`}
              tone={response.truncated ? "tone-warning" : ""}
            />
            <Stat
              label="Confidence"
              value={confidence ? confidence : "unrated"}
              tone={
                confidence === "high"
                  ? "tone-success"
                  : confidence === "medium"
                    ? "tone-warning"
                    : confidence === "low"
                      ? "tone-danger"
                      : "tone-muted"
              }
            />
            <Stat label="Execution" value={formatMs(response.metadata.execution_ms)} />
            <Stat label="Model" value={response.metadata.model ?? "local"} />
            {response.truncated && (
              <span className="notice-chip">
                <AlertTriangle size={13} /> Truncated at {response.row_count} rows
              </span>
            )}
          </div>

          {response.evaluation && (
            <details
              className={`eval-panel tone-${evaluationTone(response.evaluation.status)}`}
              open={evalOpen}
              onToggle={(event) => setEvalOpen(event.currentTarget.open)}
            >
              <summary>
                <span>
                  <ShieldCheck size={16} />
                  Evaluation: {humanize(response.evaluation.status)}
                </span>
                <span className={`pill tone-${evaluationTone(response.evaluation.status)}`}>
                  {response.evaluation.confidence} confidence
                </span>
                <ChevronDown size={15} className="chevron" />
              </summary>
              <div className="eval-body">
                <p>{response.evaluation.summary}</p>
                <ul className="check-list">
                  {response.evaluation.checks.map((check) => (
                    <li key={`${check.name}-${check.detail}`}>
                      {checkIcon(check)}
                      <div>
                        <strong>{humanize(check.name)}</strong>
                        <span>{check.detail}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                {!verified && (
                  <p className="unverified-note">
                    <Info size={14} />
                    This result is not presented as verified. Treat it with caution.
                  </p>
                )}
              </div>
            </details>
          )}

          <div className="result-panel">
            <div className="result-toolbar">
              <div className="segmented" role="tablist" aria-label="Result view">
                <button
                  type="button"
                  className={view === "table" ? "active" : ""}
                  onClick={() => setView("table")}
                  role="tab"
                  aria-selected={view === "table"}
                >
                  <Table2 size={14} /> Table
                </button>
                <button
                  type="button"
                  className={view === "chart" ? "active" : ""}
                  onClick={() => setView("chart")}
                  role="tab"
                  aria-selected={view === "chart"}
                  disabled={!chart}
                  title={!chart ? "A chart needs one category and one numeric column." : undefined}
                >
                  <BarChart3 size={14} /> Chart
                </button>
                <button
                  type="button"
                  className={view === "json" ? "active" : ""}
                  onClick={() => setView("json")}
                  role="tab"
                  aria-selected={view === "json"}
                >
                  <FileJson size={14} /> JSON
                </button>
              </div>
              <span className="result-count">
                <Rows3 size={14} /> {response.row_count} row{response.row_count === 1 ? "" : "s"}
              </span>
            </div>

            {view === "table" && (
              <div className="table-wrap">
                {response.columns.length === 0 || rows.length === 0 ? (
                  <div className="empty-result">
                    <Database size={22} />
                    <p>No rows were returned for this question.</p>
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        {response.columns.map((column) => (
                          <th key={column.name} title={`${column.type} · ${column.format}`}>
                            <span className="th-label">{column.label}</span>
                            {column.name !== column.label && (
                              <span className="th-name">{column.name}</span>
                            )}
                            <span className="th-type">{column.format}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {response.columns.map((column, columnIndex) => {
                            const value = row[columnIndex];
                            const numeric =
                              column.format === "number" ||
                              column.format === "currency" ||
                              column.format === "percentage";
                            return (
                              <td
                                key={column.name}
                                className={numeric ? "numeric" : ""}
                                title={value === null || value === undefined ? "null" : String(value)}
                              >
                                {formatCell(value, column.format)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {view === "chart" && chart && (
              <div className="chart-panel">
                <div className="chart-head">
                  <div>
                    <span className="chart-kicker">
                      <TrendingUp size={14} /> {chart.y} by {chart.x}
                    </span>
                    <p>Aggregated from the returned rows.</p>
                  </div>
                  <span className="pill pill-muted">{chart.points.length} categories</span>
                </div>
                <div className="bar-chart" role="img" aria-label={`${chart.y} by ${chart.x}`}>
                  {chart.points.map((point) => {
                    const max = Math.max(...chart.points.map((item) => Math.abs(item.value)), 1);
                    const width = Math.max(2, (Math.abs(point.value) / max) * 100);
                    return (
                      <div className="bar-row" key={point.label}>
                        <span className="bar-label" title={point.label}>
                          {point.label}
                        </span>
                        <span className="bar-track">
                          <span
                            className={`bar-fill ${point.value < 0 ? "negative" : ""}`}
                            style={{ width: `${width}%` }}
                          />
                        </span>
                        <span className="bar-value">
                          {formatCell(point.value, response.columns.find((c) => c.label === chart.y)?.format ?? "number")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {view === "json" && (
              <div className="json-panel">
                <div className="json-toolbar">
                  <span>
                    <Code2 size={14} /> Full response envelope
                  </span>
                  <CopyButton text={JSON.stringify(response, null, 2)} label="Copy JSON" />
                </div>
                <pre>{JSON.stringify(response, null, 2)}</pre>
              </div>
            )}
          </div>

          {response.sql && (
            <details className="sql-panel">
              <summary>
                <span>
                  <Code2 size={15} /> Generated SQL
                </span>
                <span className="pill tone-success">
                  <Lock size={12} /> read-only
                </span>
                <ChevronDown size={15} className="chevron" />
              </summary>
              <div className="sql-body">
                <pre>{response.sql}</pre>
                <CopyButton text={response.sql} label="Copy SQL" />
              </div>
            </details>
          )}

          <footer className="response-footer">
            <div className="meta-grid">
              <span>
                <strong>Model</strong> {response.metadata.model ?? "—"} ·{" "}
                {response.metadata.provider ?? "—"}
              </span>
              <span>
                <strong>Total</strong> {formatMs(response.metadata.total_ms)}
                {response.metadata.execution_ms != null && (
                  <> · exec {formatMs(response.metadata.execution_ms)}</>
                )}
              </span>
              {response.metadata.schema_tables.length > 0 && (
                <span>
                  <strong>Tables</strong> {response.metadata.schema_tables.join(", ")}
                </span>
              )}
              <span>
                <strong>Attempts</strong> {response.metadata.generation_attempts}
              </span>
            </div>
            {!response.sql && response.status === "success" && (
              <span className="sql-hint">
                <Info size={13} /> SQL hidden. Enable “Include SQL” in the composer to inspect it.
              </span>
            )}
          </footer>
        </>
      )}

      {response.status === "clarification_needed" && response.clarification && (
        <div className="state-panel tone-warning">
          <div className="state-icon">
            <CircleHelp size={22} />
          </div>
          <div>
            <h4>I need a little more detail</h4>
            <p>{response.clarification.message}</p>
            {response.clarification.missing.length > 0 && (
              <div className="chip-row">
                {response.clarification.missing.map((item) => (
                  <span className="chip" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            )}
            <p className="state-hint">Rephrase the question with the missing detail and ask again.</p>
          </div>
        </div>
      )}

      {response.status === "blocked" && response.blocked && (
        <div className="state-panel tone-danger">
          <div className="state-icon">
            <ShieldAlert size={22} />
          </div>
          <div>
            <h4>This request was stopped</h4>
            <p>{response.blocked.message}</p>
            <div className="chip-row">
              <span className="chip chip-danger">rule: {response.blocked.rule}</span>
            </div>
            <p className="state-hint">
              Guardrails are enforced in code, not only in the model prompt. Only read-only
              questions over allowlisted data are permitted.
            </p>
          </div>
        </div>
      )}

      {response.status === "error" && response.error && (
        <div className="state-panel tone-danger">
          <div className="state-icon">
            <XCircle size={22} />
          </div>
          <div>
            <h4>Something went wrong</h4>
            <p>{response.error.message}</p>
            <div className="chip-row">
              <span className="chip chip-danger">code: {response.error.code}</span>
              {response.error.retryable && <span className="chip">retryable</span>}
            </div>
            {response.evaluation && (
              <p className="state-hint">
                Evaluation: {response.evaluation.status} · {response.evaluation.summary}
              </p>
            )}
          </div>
        </div>
      )}

      {response.status === "accepted" && (
        <div className="state-panel tone-info">
          <div className="state-icon">
            <Clock3 size={22} />
          </div>
          <div>
            <h4>Accepted for callback delivery</h4>
            <p>{response.answer_summary}</p>
            {response.metadata.callback_url && (
              <p className="state-hint">Callback: {response.metadata.callback_url}</p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
