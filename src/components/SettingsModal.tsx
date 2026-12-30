import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, ExternalLink, Loader2, Server, Settings2, X, XCircle } from "lucide-react";
import type { HealthResponse } from "../types";
import type { ClientConfig } from "../api";

interface Props {
  open: boolean;
  config: ClientConfig;
  onClose: () => void;
  onSave: (config: ClientConfig) => void;
  onTest: (config: ClientConfig) => Promise<HealthResponse>;
}

export default function SettingsModal({ open, config, onClose, onSave, onTest }: Props) {
  const [base, setBase] = useState(config.apiBase);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    { ok: true; health: HealthResponse } | { ok: false; message: string } | null
  >(null);

  useEffect(() => {
    if (open) {
      setBase(config.apiBase);
      setApiKey(config.apiKey);
      setTestResult(null);
    }
  }, [open, config]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    if (open) window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const health = await onTest({ apiBase: base, apiKey });
      setTestResult({ ok: true, health });
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : "Connection failed",
      });
    } finally {
      setTesting(false);
    }
  }

  function save() {
    onSave({ apiBase: base.trim(), apiKey: apiKey.trim() });
    onClose();
  }

  const docsUrl = `${base.replace(/\/+$/, "") || ""}/docs`;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div className="modal-title">
            <span className="modal-icon">
              <Settings2 size={18} />
            </span>
            <div>
              <h2 id="settings-title">Connection settings</h2>
              <p>Point the UI at your FastAPI service.</p>
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <label className="field">
            <span>API base URL</span>
            <div className="input-with-icon">
              <Server size={15} />
              <input
                value={base}
                onChange={(event) => setBase(event.target.value)}
                placeholder="Leave blank to use the Vite/nginx proxy"
                spellCheck={false}
              />
            </div>
            <small>
              Leave blank for local development: Vite proxies <code>/v1</code> and <code>/health</code>{" "}
              to <code>http://127.0.0.1:8000</code>.
            </small>
          </label>

          <label className="field">
            <span>API key</span>
            <div className="input-with-icon">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="dev-key-change-me"
                spellCheck={false}
                autoComplete="off"
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <small>
              Stored only in your browser. Every <code>/v1</code> call is authenticated.
            </small>
          </label>

          {testResult && (
            <div className={`test-result ${testResult.ok ? "ok" : "fail"}`}>
              {testResult.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
              <div>
                {testResult.ok ? (
                  <>
                    <strong>Connected</strong>
                    <span>
                      Service {testResult.health.status} · DB {testResult.health.database.status} · LLM{" "}
                      {testResult.health.llm.status} ({testResult.health.model})
                    </span>
                  </>
                ) : (
                  <>
                    <strong>Connection failed</strong>
                    <span>{testResult.message}</span>
                  </>
                )}
              </div>
            </div>
          )}

          <a className="docs-link" href={docsUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={14} /> Open the interactive API docs
          </a>
        </div>

        <footer className="modal-footer">
          <button type="button" className="button ghost" onClick={test} disabled={testing}>
            {testing ? <Loader2 size={15} className="spin" /> : <Server size={15} />}
            Test connection
          </button>
          <div className="modal-footer-right">
            <button type="button" className="button ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="button primary" onClick={save}>
              Save settings
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
