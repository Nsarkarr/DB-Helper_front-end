import {
  BookOpen,
  Cpu,
  Database,
  ExternalLink,
  MessageSquarePlus,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { HealthResponse, SchemaResponse } from "../types";
import SchemaBrowser from "./SchemaBrowser";

interface Props {
  open: boolean;
  onClose: () => void;
  schema: SchemaResponse | null;
  datasetId: string | null;
  onDatasetChange: (id: string) => void;
  health: HealthResponse | null;
  healthError: string | null;
  onOpenSettings: () => void;
  onNewChat: () => void;
  onRefreshSchema: () => void;
  refreshing: boolean;
  schemaLoading: boolean;
  docsUrl: string;
}

function healthTone(status?: string) {
  if (status === "ok") return "ok";
  if (status === "degraded") return "warn";
  if (status === "down") return "down";
  return "muted";
}

export default function Sidebar({
  open,
  onClose,
  schema,
  datasetId,
  onDatasetChange,
  health,
  healthError,
  onOpenSettings,
  onNewChat,
  onRefreshSchema,
  refreshing,
  schemaLoading,
  docsUrl,
}: Props) {
  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} role="presentation" />}
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark">
              <Sparkles size={18} />
            </span>
            <div>
              <span className="brand-name">Querywise</span>
              <span className="brand-tag">NL → SQL</span>
            </div>
          </div>
          <button type="button" className="icon-button sidebar-close" onClick={onClose} aria-label="Close sidebar">
            <X size={18} />
          </button>
        </div>

        <button type="button" className="new-chat" onClick={onNewChat}>
          <MessageSquarePlus size={16} />
          New conversation
          <span className="shortcut">⌘ K</span>
        </button>

        <div className="sidebar-scroll">
          <SchemaBrowser
            schema={schema}
            datasetId={datasetId}
            onDatasetChange={onDatasetChange}
            onRefresh={onRefreshSchema}
            refreshing={refreshing}
            loading={schemaLoading}
          />

          <div className="sidebar-links">
            <a href={docsUrl} target="_blank" rel="noreferrer">
              <BookOpen size={14} /> API documentation <ExternalLink size={12} />
            </a>
            <button type="button" onClick={onOpenSettings}>
              <Settings size={14} /> Connection settings
            </button>
          </div>
        </div>

        <footer className="sidebar-footer">
          <button type="button" className="health-card" onClick={onOpenSettings}>
            <span className={`health-dot ${healthTone(health?.status)}`} />
            <span className="health-copy">
              <strong>
                {healthError
                  ? "Service unreachable"
                  : health
                    ? health.status === "ok"
                      ? "All systems operational"
                      : "Degraded service"
                    : "Checking service…"}
              </strong>
              <span>
                {health?.model ? `${health.model} · ${health.provider}` : "local model"}
              </span>
            </span>
            <ShieldCheck size={16} className="health-shield" />
          </button>
          <div className="health-detail">
            <span className={`inline-dot ${healthTone(health?.database.status)}`}>
              <Database size={11} /> PostgreSQL
            </span>
            <span className={`inline-dot ${healthTone(health?.llm.status)}`}>
              <Cpu size={11} /> {health?.llm.status === "ok" ? "LLM ready" : "LLM"}
            </span>
            {health && <span className="version">v{health.version}</span>}
          </div>
        </footer>
      </aside>
    </>
  );
}
