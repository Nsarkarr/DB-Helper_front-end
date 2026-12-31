import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  EyeOff,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import {
  addHiddenColumn,
  createUser,
  deleteUser,
  fetchAdminConfig,
  fetchHiddenColumns,
  fetchUsers,
  removeHiddenColumn,
  testDatabaseUrl,
  updateDatabaseUrl,
  updateUser,
} from "../api";
import type { ClientConfig, CurrentUser } from "../api";
import type {
  AdminConfig,
  DiscoveredSchema,
  HiddenColumnItem,
  SchemaResponse,
  UserRecord,
} from "../types";

interface Props {
  open: boolean;
  config: ClientConfig;
  schema: SchemaResponse | null;
  currentUser?: CurrentUser | null;
  onLogout?: () => void;
  onClose: () => void;
  onSchemaChanged: () => void;
}

export default function AdminPage({
  open,
  config,
  schema,
  currentUser,
  onLogout,
  onClose,
  onSchemaChanged,
}: Props) {
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null);
  const [dbUrl, setDbUrl] = useState("");
  const [dbBusy, setDbBusy] = useState<"test" | "save" | null>(null);
  const [dbMessage, setDbMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredSchema[]>([]);

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "user">("user");
  const [userBusy, setUserBusy] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const [hidden, setHidden] = useState<HiddenColumnItem[]>([]);
  const [hideDataset, setHideDataset] = useState("");
  const [hideTable, setHideTable] = useState("");
  const [hideColumn, setHideColumn] = useState("");
  const [hideBusy, setHideBusy] = useState(false);
  const [hideError, setHideError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [cfg, userList, hiddenList] = await Promise.all([
        fetchAdminConfig(config),
        fetchUsers(config),
        fetchHiddenColumns(config),
      ]);
      setAdminConfig(cfg);
      setUsers(userList.users);
      setHidden(hiddenList.items);
    } catch (error) {
      setDbMessage({
        ok: false,
        text: error instanceof Error ? error.message : "Could not load admin configuration",
      });
    }
  }, [config]);

  useEffect(() => {
    if (open) {
      setDbMessage(null);
      void load();
    }
  }, [open, load]);

  const datasetOptions = useMemo(
    () => (schema?.datasets ?? []).map((d) => d.id),
    [schema],
  );
  const tableOptions = useMemo(() => {
    const ds = schema?.datasets.find((d) => d.id === hideDataset);
    return ds?.tables.map((t) => t.name) ?? [];
  }, [schema, hideDataset]);
  const columnOptions = useMemo(() => {
    const ds = schema?.datasets.find((d) => d.id === hideDataset);
    const table = ds?.tables.find((t) => t.name === hideTable);
    return table?.columns.map((c) => c.name) ?? [];
  }, [schema, hideDataset, hideTable]);

  const isHidden = (dataset: string, table: string, column: string) =>
    hidden.some(
      (h) => h.dataset === dataset && h.table_name === table && h.column_name === column,
    );

  if (!open) return null;

  async function handleTestDb() {
    setDbBusy("test");
    setDbMessage(null);
    setDiscovered([]);
    try {
      const result = await testDatabaseUrl(config, dbUrl.trim());
      setDbMessage({ ok: result.ok, text: result.detail });
      if (result.ok) setDiscovered(result.schemas);
    } catch (error) {
      setDbMessage({
        ok: false,
        text: error instanceof Error ? error.message : "Connection test failed",
      });
    } finally {
      setDbBusy(null);
    }
  }

  async function handleSaveDb() {
    setDbBusy("save");
    setDbMessage(null);
    try {
      const result = await updateDatabaseUrl(config, dbUrl.trim());
      setAdminConfig((prev) =>
        prev
          ? { ...prev, database_url_masked: result.database_url_masked, database_url_source: "ui" }
          : prev,
      );
      setDbMessage({
        ok: true,
        text: `Saved and reconnected. Datasets now live: ${
          result.datasets_refreshed.join(", ") || "none"
        }.`,
      });
      setDiscovered(result.discovered_schemas);
      setDbUrl("");
      onSchemaChanged();
      await load();
    } catch (error) {
      setDbMessage({
        ok: false,
        text: error instanceof Error ? error.message : "Could not save the database URL",
      });
    } finally {
      setDbBusy(null);
    }
  }

  async function handleCreateUser(event: React.FormEvent) {
    event.preventDefault();
    setUserBusy(true);
    setUserError(null);
    try {
      const created = await createUser(config, newUsername.trim(), newPassword, newRole);
      setUsers((prev) => [...prev, created]);
      setNewUsername("");
      setNewPassword("");
      setNewRole("user");
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Could not create user");
    } finally {
      setUserBusy(false);
    }
  }

  async function handleUserToggle(user: UserRecord) {
    setUserError(null);
    try {
      const updated = await updateUser(config, user.id, { is_active: !user.is_active });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Could not update user");
    }
  }

  async function handleUserRole(user: UserRecord, role: "admin" | "user") {
    setUserError(null);
    try {
      const updated = await updateUser(config, user.id, { role });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Could not change role");
    }
  }

  async function handleUserResetPassword(user: UserRecord) {
    const password = window.prompt(`New password for ${user.username} (min. 6 characters):`);
    if (!password) return;
    setUserError(null);
    try {
      await updateUser(config, user.id, { password });
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Could not reset password");
    }
  }

  async function handleUserDelete(user: UserRecord) {
    if (!window.confirm(`Delete user ${user.username}? This cannot be undone.`)) return;
    setUserError(null);
    try {
      await deleteUser(config, user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Could not delete user");
    }
  }

  async function handleAddHidden(event: React.FormEvent) {
    event.preventDefault();
    setHideBusy(true);
    setHideError(null);
    try {
      const created = await addHiddenColumn(config, {
        dataset: hideDataset,
        table_name: hideTable,
        column_name: hideColumn,
      });
      setHidden((prev) => [...prev, created]);
      onSchemaChanged();
      setHideColumn("");
    } catch (error) {
      setHideError(error instanceof Error ? error.message : "Could not hide field");
    } finally {
      setHideBusy(false);
    }
  }

  async function handleRemoveHidden(item: HiddenColumnItem) {
    setHideError(null);
    try {
      await removeHiddenColumn(config, item);
      setHidden((prev) =>
        prev.filter(
          (h) =>
            !(
              h.dataset === item.dataset &&
              h.table_name === item.table_name &&
              h.column_name === item.column_name
            ),
        ),
      );
      onSchemaChanged();
    } catch (error) {
      setHideError(error instanceof Error ? error.message : "Could not unhide field");
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <button type="button" className="button ghost small" onClick={onClose}>
          <ArrowLeft size={14} /> Back to chat
        </button>
        <div className="admin-title">
          <ShieldCheck size={20} />
          <div>
            <h2>Administration</h2>
            <p>Database connection, user accounts, and guardrail restrictions.</p>
          </div>
        </div>
        <div className="admin-header-actions">
          {currentUser && (
            <span className="user-menu" title={`Logged in as ${currentUser.username} (${currentUser.role})`}>
              <span className="user-avatar" aria-hidden="true">
                {currentUser.username.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <span className="user-menu-text">
                <span className="user-name">{currentUser.username}</span>
                <span className={`role-badge ${currentUser.role}`}>{currentUser.role}</span>
              </span>
              {onLogout && (
                <button
                  type="button"
                  className="button ghost small logout-button"
                  onClick={onLogout}
                  title={`Log out (${currentUser.username})`}
                >
                  <LogOut size={14} /> Log out
                </button>
              )}
            </span>
          )}
          <button type="button" className="button ghost small" onClick={() => void load()}>
            <RefreshCw size={14} /> Reload
          </button>
        </div>
      </header>

      <div className="admin-grid">
        {/* ------------------------------------------------------ database */}
        <section className="admin-card">
          <h3>
            <Database size={16} /> PostgreSQL connection
          </h3>
          <p className="admin-card-copy">
            Data database URL: <code>{adminConfig?.database_url_masked ?? "…"}</code> (
            {adminConfig?.database_url_source === "ui" ? "saved in UI" : "from .env"})
          </p>
          <p className="admin-card-copy">
            Application database (users &amp; restrictions):{" "}
            <code>
              {adminConfig?.app_database_url_masked ??
                "shared with the data database (set APP_DATABASE_URL to separate)"}
            </code>
            {adminConfig?.app_database_url_masked ? " (from .env, read-only here)" : ""}
          </p>
          <label className="field">
            <span>New database URL</span>
            <input
              value={dbUrl}
              onChange={(event) => setDbUrl(event.target.value)}
              placeholder="postgresql://user:password@host:5432/database"
              spellCheck={false}
              autoComplete="off"
            />
            <small>
              Test first: eligible schemas are discovered and previewed below. Saving
              reconnects immediately and turns each schema into a live dataset — no
              restart, no schema.json edits. The password is never shown back.
            </small>
          </label>
          {discovered.length > 0 && (
            <div className="discovered-schemas">
              <strong>Discovered schemas — will become datasets on save:</strong>
              <ul>
                {discovered.map((s) => (
                  <li key={s.schema_name}>
                    <code>{s.schema_name}</code> → dataset <code>{s.dataset_id}</code> ·{" "}
                    {s.table_count} table{s.table_count === 1 ? "" : "s"}
                    {s.already_active ? " · already active" : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {dbMessage && (
            <div className={`test-result ${dbMessage.ok ? "ok" : "fail"}`}>
              {dbMessage.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
              <div>
                <strong>{dbMessage.ok ? "Done" : "Failed"}</strong>
                <span>{dbMessage.text}</span>
              </div>
            </div>
          )}
          <div className="admin-actions">
            <button
              type="button"
              className="button ghost small"
              onClick={() => void handleTestDb()}
              disabled={dbBusy !== null || !dbUrl.trim()}
            >
              {dbBusy === "test" ? <Loader2 size={14} className="spin" /> : <Database size={14} />}
              Test connection
            </button>
            <button
              type="button"
              className="button primary small"
              onClick={() => void handleSaveDb()}
              disabled={dbBusy !== null || !dbUrl.trim()}
            >
              {dbBusy === "save" ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
              Save &amp; reconnect
            </button>
          </div>
        </section>

        {/* --------------------------------------------------- hidden fields */}
        <section className="admin-card">
          <h3>
            <EyeOff size={16} /> Hidden fields (guardrail restrictions)
          </h3>
          <p className="admin-card-copy">
            A hidden field is removed from the model prompt and blocked by the guardrails for{" "}
            <strong>every</strong> user — including administrators — until unhidden here.
          </p>
          <form onSubmit={handleAddHidden} className="admin-form-row">
            <label className="field">
              <span>Dataset</span>
              <select
                value={hideDataset}
                onChange={(event) => {
                  setHideDataset(event.target.value);
                  setHideTable("");
                  setHideColumn("");
                }}
              >
                <option value="">Select…</option>
                {datasetOptions.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Table</span>
              <select
                value={hideTable}
                onChange={(event) => {
                  setHideTable(event.target.value);
                  setHideColumn("");
                }}
                disabled={!hideDataset}
              >
                <option value="">Select…</option>
                {tableOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Field</span>
              <select
                value={hideColumn}
                onChange={(event) => setHideColumn(event.target.value)}
                disabled={!hideTable}
              >
                <option value="">Select…</option>
                {columnOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="button primary small"
              disabled={hideBusy || !hideDataset || !hideTable || !hideColumn || isHidden(hideDataset, hideTable, hideColumn)}
            >
              {hideBusy ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Hide
            </button>
          </form>
          {hideError && (
            <div className="test-result fail">
              <XCircle size={17} />
              <div>
                <strong>Failed</strong>
                <span>{hideError}</span>
              </div>
            </div>
          )}
          {hidden.length === 0 ? (
            <p className="admin-empty">No fields are hidden by an administrator right now.</p>
          ) : (
            <ul className="admin-list">
              {hidden.map((item) => (
                <li key={`${item.dataset}.${item.table_name}.${item.column_name}`}>
                  <code>
                    {item.dataset}.{item.table_name}.{item.column_name}
                  </code>
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => void handleRemoveHidden(item)}
                    title="Unhide this field"
                  >
                    <Trash2 size={13} /> Unhide
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---------------------------------------------------------- users */}
        <section className="admin-card admin-card-wide">
          <h3>
            <Users size={16} /> Users
          </h3>
          <p className="admin-card-copy">
            Administrators can configure the service and ask write questions in chat. Normal
            users are read-only. API keys (SDK/scripts) always act as read-only users.
          </p>

          <form onSubmit={handleCreateUser} className="admin-form-row">
            <label className="field">
              <span>Username</span>
              <input
                value={newUsername}
                onChange={(event) => setNewUsername(event.target.value)}
                placeholder="username"
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="min. 6 characters"
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select
                value={newRole}
                onChange={(event) => setNewRole(event.target.value as "admin" | "user")}
              >
                <option value="user">User (read-only)</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <button
              type="submit"
              className="button primary small"
              disabled={userBusy || !newUsername.trim() || newPassword.length < 6}
            >
              {userBusy ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Add user
            </button>
          </form>
          {userError && (
            <div className="test-result fail">
              <XCircle size={17} />
              <div>
                <strong>Failed</strong>
                <span>{userError}</span>
              </div>
            </div>
          )}

          <table className="admin-users-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.username}</td>
                  <td>
                    <select
                      value={user.role}
                      onChange={(event) =>
                        void handleUserRole(user, event.target.value as "admin" | "user")
                      }
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td>{user.is_active ? "Active" : "Disabled"}</td>
                  <td className="admin-row-actions">
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => void handleUserToggle(user)}
                    >
                      {user.is_active ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => void handleUserResetPassword(user)}
                    >
                      Reset password
                    </button>
                    <button
                      type="button"
                      className="button ghost small danger"
                      onClick={() => void handleUserDelete(user)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="admin-empty">
                    No users loaded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
