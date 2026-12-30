import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  Globe2,
  LineChart,
  Loader2,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Split,
  Trophy,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import {
  ApiError,
  clearSession,
  fetchHealth,
  fetchSchema,
  loadConfig,
  loadMessages,
  loadSessionId,
  newSessionId,
  refreshSchema,
  runQuery,
  saveConfig,
  saveMessages,
  saveSessionId,
  type ClientConfig,
} from "./api";
import type { ChatMessage, HealthResponse, QueryResponse, SchemaResponse } from "./types";
import ResponseCard from "./components/ResponseCard";
import Sidebar from "./components/Sidebar";
import Composer from "./components/Composer";
import SettingsModal from "./components/SettingsModal";
import CopyButton from "./components/CopyButton";

const DATASET_STORAGE = "ttq.dataset";

interface Example {
  title: string;
  question: string;
  icon: typeof Globe2;
  tint: string;
}

const EXAMPLES: Example[] = [
  {
    title: "Revenue by region",
    question: "Total sales by region last month",
    icon: Globe2,
    tint: "emerald",
  },
  {
    title: "Top products",
    question: "Top 5 products by revenue this year",
    icon: Trophy,
    tint: "amber",
  },
  {
    title: "Order volume",
    question: "How many orders were placed in the last 30 days?",
    icon: ShoppingCart,
    tint: "sky",
  },
  {
    title: "Channel mix",
    question: "Average order value by channel",
    icon: Split,
    tint: "violet",
  },
  {
    title: "Customer spend",
    question: "Which customers have spent the most?",
    icon: Users,
    tint: "rose",
  },
  {
    title: "Monthly trend",
    question: "Monthly revenue trend for the last 6 months",
    icon: LineChart,
    tint: "cyan",
  },
];

function docsUrl(config: ClientConfig): string {
  return `${config.apiBase.replace(/\/+$/, "")}/docs`;
}

function HealthPill({ health, error }: { health: HealthResponse | null; error: string | null }) {
  const tone = error ? "down" : health?.status === "ok" ? "ok" : health ? "warn" : "muted";
  const label = error
    ? "Offline"
    : health?.status === "ok"
      ? "Operational"
      : health
        ? "Degraded"
        : "Connecting";
  return (
    <span className={`health-pill ${tone}`} title={
      error
        ? error
        : health
          ? `DB: ${health.database.detail} LLM: ${health.llm.detail}`
          : "Checking health"
    }>
      <span className={`health-dot ${tone}`} />
      <span>{label}</span>
      {health?.model && <span className="health-model">{health.model}</span>}
    </span>
  );
}

function PendingCard({ elapsed }: { elapsed: number }) {
  const steps = [
    "Selecting relevant tables",
    "Generating a read-only query",
    "Enforcing guardrails",
    "Executing with PostgreSQL",
    "Evaluating the result",
  ];
  const active = Math.min(steps.length - 1, Math.floor(elapsed / 3));
  return (
    <div className="assistant-message">
      <div className="assistant-avatar">
        <Sparkles size={17} />
      </div>
      <div className="response-card pending-card">
        <div className="pending-head">
          <span className="pending-orb">
            <Loader2 size={17} className="spin" />
          </span>
          <div>
            <h3>Working on your answer</h3>
            <p>{elapsed}s elapsed · the local model may take a few seconds</p>
          </div>
        </div>
        <ul className="pending-steps">
          {steps.map((step, index) => (
            <li
              key={step}
              className={index < active ? "done" : index === active ? "active" : ""}
            >
              {index < active ? (
                <CheckCircle2 size={14} />
              ) : index === active ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <span className="step-dot" />
              )}
              {step}
            </li>
          ))}
        </ul>
        <div className="skeleton-table">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

function ErrorMessage({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="assistant-message">
      <div className="assistant-avatar error">
        <WifiOff size={17} />
      </div>
      <div className="response-card tone-danger">
        <div className="state-panel tone-danger">
          <div className="state-icon">
            <AlertTriangle size={22} />
          </div>
          <div>
            <h4>Could not reach the service</h4>
            <p>{message}</p>
            <p className="state-hint">
              Check the API base URL and key in connection settings, then try again.
            </p>
            {onRetry && (
              <button type="button" className="button ghost small" onClick={onRetry}>
                <RefreshCw size={14} /> Retry question
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const initialConfig = useMemo(() => loadConfig(), []);
  const [config, setConfig] = useState<ClientConfig>(initialConfig);
  const [settingsOpen, setSettingsOpen] = useState(() => !initialConfig.apiKey);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [datasetId, setDatasetId] = useState<string | null>(
    () => localStorage.getItem(DATASET_STORAGE),
  );
  const [sessionId, setSessionId] = useState(() => loadSessionId() ?? newSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages<ChatMessage>());
  const [input, setInput] = useState("");
  const [includeSql, setIncludeSql] = useState(true);
  const [format, setFormat] = useState<"rows" | "table" | "chart">("rows");
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const startedAt = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshHealth = useCallback(
    async (cfg: ClientConfig = config) => {
      try {
        const result = await fetchHealth(cfg);
        setHealth(result);
        setHealthError(null);
      } catch (error) {
        setHealth(null);
        setHealthError(error instanceof Error ? error.message : "Service unreachable");
      }
    },
    [config],
  );

  const loadSchema = useCallback(
    async (cfg: ClientConfig = config, spinner = true) => {
      if (!cfg.apiKey) {
        setSchema(null);
        return;
      }
      if (spinner) setSchemaLoading(true);
      setSchemaError(null);
      try {
        const result = await fetchSchema(cfg);
        setSchema(result);
        const stored = localStorage.getItem(DATASET_STORAGE);
        const valid = result.datasets.some((dataset) => dataset.id === stored);
        const next = valid ? stored : (datasetId ?? result.default_dataset);
        if (next) {
          setDatasetId(next);
          localStorage.setItem(DATASET_STORAGE, next);
        }
      } catch (error) {
        setSchema(null);
        setSchemaError(error instanceof Error ? error.message : "Schema unavailable");
        if (error instanceof ApiError && error.status === 401) setSettingsOpen(true);
      } finally {
        if (spinner) setSchemaLoading(false);
      }
    },
    [config, datasetId],
  );

  useEffect(() => {
    void refreshHealth(config);
    void loadSchema(config);
    const timer = window.setInterval(() => void refreshHealth(config), 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  useEffect(() => {
    saveSessionId(sessionId);
  }, [sessionId]);

  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    if (datasetId) localStorage.setItem(DATASET_STORAGE, datasetId);
  }, [datasetId]);

  useEffect(() => {
    if (!loading) {
      setElapsed(0);
      return;
    }
    startedAt.current = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 250);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, loading]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        startNewChat();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  async function ask(questionOverride?: string) {
    const question = (questionOverride ?? input).trim();
    if (!question || loading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      question,
      createdAt: Date.now(),
    };
    setMessages((current) => [...current, userMessage]);
    setInput("");
    setLoading(true);
    setBannerDismissed(true);

    try {
      const response = await runQuery(config, question, sessionId, datasetId, {
        includeSql,
        format,
      });
      if (response.session_id) setSessionId(response.session_id);
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        response,
        createdAt: Date.now(),
      };
      setMessages((current) => [...current, assistantMessage]);
      if (response.error?.code === "llm_unavailable") void refreshHealth(config);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The service could not be reached.";
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          error: message,
          createdAt: Date.now(),
        },
      ]);
      if (error instanceof ApiError && error.status === 401) setSettingsOpen(true);
    } finally {
      setLoading(false);
    }
  }

  function startNewChat() {
    if (loading) return;
    const old = sessionId;
    if (old) void clearSession(config, old).catch(() => undefined);
    setSessionId(newSessionId());
    setMessages([]);
    setInput("");
    setSidebarOpen(false);
    saveMessages([]);
  }

  function changeDataset(next: string) {
    if (next === datasetId) return;
    setDatasetId(next);
    localStorage.setItem(DATASET_STORAGE, next);
    setMessages([]);
    setSessionId(newSessionId());
    setSidebarOpen(false);
  }

  async function handleRefreshSchema() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const result = await refreshSchema(config);
      setSchema(result);
      setSchemaError(null);
    } catch (error) {
      setSchemaError(error instanceof Error ? error.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }

  function handleSaveConfig(next: ClientConfig) {
    saveConfig(next);
    setConfig(next);
    setBannerDismissed(false);
  }

  const lastUserQuestion = [...messages].reverse().find((message) => message.role === "user");
  const showBanner =
    !bannerDismissed && (healthError || health?.status === "degraded" || schemaError);
  const activeDataset = schema?.datasets.find((dataset) => dataset.id === datasetId);
  const empty = messages.length === 0;

  return (
    <div className="app-shell">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        schema={schema}
        datasetId={datasetId}
        onDatasetChange={changeDataset}
        health={health}
        healthError={healthError}
        onOpenSettings={() => setSettingsOpen(true)}
        onNewChat={startNewChat}
        onRefreshSchema={handleRefreshSchema}
        refreshing={refreshing}
        schemaLoading={schemaLoading}
        docsUrl={docsUrl(config)}
      />

      <main className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button mobile-menu"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu size={19} />
          </button>
          <div className="topbar-title">
            <span className="eyebrow">
              <Database size={12} /> {activeDataset?.id ?? "Dataset"}
            </span>
            <h1>{empty ? "New conversation" : "Conversation"}</h1>
          </div>
          <div className="topbar-right">
            <span className="session-chip" title={`Session ${sessionId}`}>
              <Cpu size={13} />
              {sessionId.slice(0, 13)}…
              <CopyButton text={sessionId} label="" className="scratch-copy" />
            </span>
            <HealthPill health={health} error={healthError} />
            <button
              type="button"
              className="icon-button"
              onClick={() => setSettingsOpen(true)}
              title="Connection settings"
              aria-label="Connection settings"
            >
              <Settings size={18} />
            </button>
            <a
              className="icon-button"
              href={docsUrl(config)}
              target="_blank"
              rel="noreferrer"
              title="API documentation"
              aria-label="API documentation"
            >
              <ExternalLink size={18} />
            </a>
          </div>
        </header>

        {showBanner && (
          <div className="status-banner">
            <span className="banner-icon">
              {healthError || schemaError ? <WifiOff size={16} /> : <AlertTriangle size={16} />}
            </span>
            <div>
              <strong>
                {healthError
                  ? "The query service is unreachable"
                  : schemaError
                    ? "The schema could not be loaded"
                    : "Some components are degraded"}
              </strong>
              <span>
                {healthError ??
                  schemaError ??
                  `${health?.database.status === "down" ? "PostgreSQL is down. " : ""}${
                    health?.llm.status === "down" ? "The local model is unavailable." : ""
                  }`}
              </span>
            </div>
            <button type="button" className="button ghost small" onClick={() => setSettingsOpen(true)}>
              <Settings size={14} /> Fix connection
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="conversation">
          {empty ? (
            <section className="hero">
              <div className="hero-badge">
                <span className="hero-dot" />
                Local model · Guardrailed · Read-only
              </div>
              <h2>
                Ask your data <span>anything.</span>
              </h2>
              <p className="hero-copy">
                Plain-English questions become safe PostgreSQL queries. Every answer is
                checked, explained, and returned with a confidence you can inspect.
              </p>
              <div className="hero-chips">
                <span>
                  <ShieldCheck size={13} /> Code-enforced guardrails
                </span>
                <span>
                  <Database size={13} /> Allowlisted schema
                </span>
                <span>
                  <CheckCircle2 size={13} /> Evaluated results
                </span>
              </div>

              <div className="example-grid">
                {EXAMPLES.map((example) => {
                  const Icon = example.icon;
                  return (
                    <button
                      type="button"
                      className={`example-card tint-${example.tint}`}
                      key={example.title}
                      onClick={() => void ask(example.question)}
                    >
                      <span className="example-icon">
                        <Icon size={17} />
                      </span>
                      <span className="example-text">
                        <strong>{example.title}</strong>
                        <span>{example.question}</span>
                      </span>
                      <ArrowRight size={15} className="example-arrow" />
                    </button>
                  );
                })}
              </div>
              <p className="hero-footnote">
                The demo dataset contains customers, products, orders, order items, regions, and
                staff. Sensitive fields are hidden before the model ever sees them.
              </p>
            </section>
          ) : (
            <div className="message-list">
              {messages.map((message) =>
                message.role === "user" ? (
                  <div className="user-message" key={message.id}>
                    <div className="user-bubble">{message.question}</div>
                    <div className="user-avatar">You</div>
                  </div>
                ) : message.response ? (
                  <div className="assistant-message" key={message.id}>
                    <div className="assistant-avatar">
                      <Sparkles size={17} />
                    </div>
                    <ResponseCard response={message.response as QueryResponse} />
                  </div>
                ) : (
                  <ErrorMessage
                    key={message.id}
                    message={message.error ?? "Unknown error"}
                    onRetry={
                      lastUserQuestion?.question
                        ? () => void ask(lastUserQuestion.question)
                        : undefined
                    }
                  />
                ),
              )}
              {loading && <PendingCard elapsed={elapsed} />}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <Composer
          value={input}
          onChange={setInput}
          onSubmit={() => void ask()}
          loading={loading}
          includeSql={includeSql}
          onIncludeSqlChange={setIncludeSql}
          format={format}
          onFormatChange={setFormat}
          elapsed={elapsed}
          disabled={!config.apiKey}
        />
      </main>

      <SettingsModal
        open={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
        onTest={async (cfg) => {
          const result = await fetchHealth(cfg);
          if (cfg.apiKey) {
            try {
              await fetchSchema(cfg);
            } catch (error) {
              if (error instanceof ApiError && error.status === 401) throw error;
            }
          }
          return result;
        }}
      />
    </div>
  );
}
