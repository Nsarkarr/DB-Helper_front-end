import { useState } from "react";
import {
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from "lucide-react";

interface Props {
  onLogin: (username: string, password: string) => Promise<void>;
  error: string | null;
}

/**
 * Full-screen login gate. Rendered INSTEAD of the application whenever
 * there is no valid login session — the chat UI, schema browser, and
 * admin page are not mounted (not merely hidden) until login succeeds.
 */
export default function LoginPage({ onLogin, error }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setLocalError(null);
    try {
      await onLogin(username.trim(), password);
      setPassword("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  const shownError = localError ?? error;

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <span className="login-brand-mark">
            <Sparkles size={22} />
          </span>
          <div>
            <h1>Querywise</h1>
            <p>Natural language → SQL, guardrailed and read-only.</p>
          </div>
        </div>

        <form onSubmit={submit} className="login-form">
          <h2 id="login-title">Log in to continue</h2>
          <p className="login-subtitle">
            Sign in to query your data. Administrators get the configuration page.
          </p>

          <label className="field">
            <span>Username</span>
            <div className="input-with-icon">
              <User size={15} />
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="e.g. admin"
                autoComplete="username"
                autoFocus
              />
            </div>
          </label>

          <label className="field">
            <span>Password</span>
            <div className="input-with-icon">
              <Lock size={15} />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Your password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {shownError && (
            <div className="test-result fail">
              <XCircle size={17} />
              <div>
                <strong>Could not log in</strong>
                <span>{shownError}</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="button primary login-submit"
            disabled={busy || !username.trim() || !password}
          >
            {busy ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />} Log in
          </button>

          <p className="login-hint">
            First run? The bootstrap administrator is <code>admin / admin123</code> — change
            the password in the admin page after logging in.
          </p>
        </form>

        <div className="login-footnotes">
          <span>
            <ShieldCheck size={13} /> Code-enforced guardrails
          </span>
          <span>
            <Database size={13} /> Allowlisted schema
          </span>
        </div>
      </div>
    </div>
  );
}
