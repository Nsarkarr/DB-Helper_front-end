import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Database,
  DollarSign,
  Hash,
  KeyRound,
  Link2,
  Lock,
  Percent,
  RefreshCw,
  Search,
  ToggleLeft,
  Type,
} from "lucide-react";
import type { DatasetSchema, SchemaColumn, SchemaResponse, SchemaTable } from "../types";

interface Props {
  schema: SchemaResponse | null;
  datasetId: string | null;
  onDatasetChange: (id: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  loading: boolean;
}

function typeGlyph(type: string) {
  const lowered = type.toLowerCase();
  if (/(int|numeric|decimal|float|double|real|money)/.test(lowered)) return <Hash size={13} />;
  if (/(date|time)/.test(lowered)) return <CalendarDays size={13} />;
  if (/bool/.test(lowered)) return <ToggleLeft size={13} />;
  return <Type size={13} />;
}

function formatBadge(column: SchemaColumn) {
  if (column.format === "currency") return <DollarSign size={11} className="format-icon" />;
  if (column.format === "percentage") return <Percent size={11} className="format-icon" />;
  return null;
}

function ColumnRow({ column }: { column: SchemaColumn }) {
  return (
    <li className={`schema-column ${column.sensitive ? "sensitive" : ""}`}>
      <div className="column-main">
        <span className="column-glyph">{typeGlyph(column.type)}</span>
        <span className="column-name">{column.name}</span>
        <span className="column-type">{column.type}</span>
        {column.primary_key && (
          <span className="micro-badge pk" title="Primary key">
            <KeyRound size={10} /> PK
          </span>
        )}
        {column.foreign_key && (
          <span className="micro-badge fk" title={`Foreign key → ${column.foreign_key}`}>
            <Link2 size={10} /> FK
          </span>
        )}
        {formatBadge(column)}
        {column.sensitive && (
          <span className="micro-badge sensitive" title="Excluded from prompts and results">
            <Lock size={10} /> excluded
          </span>
        )}
      </div>
      {column.description && <p className="column-description">{column.description}</p>}
      {!column.sensitive && column.sample_values.length > 0 && (
        <div className="sample-row">
          {column.sample_values.slice(0, 5).map((sample) => (
            <span className="sample-chip" key={sample}>
              {sample}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

function TableItem({
  table,
  expanded,
  onToggle,
}: {
  table: SchemaTable;
  expanded: boolean;
  onToggle: () => void;
}) {
  const estimate =
    table.row_estimate === null
      ? null
      : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
          table.row_estimate,
        );
  return (
    <div className={`schema-table ${expanded ? "expanded" : ""}`}>
      <button type="button" className="table-header" onClick={onToggle} aria-expanded={expanded}>
        <span className="table-caret">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
        <Database size={14} className="table-icon" />
        <span className="table-name">{table.name}</span>
        {estimate && <span className="table-estimate">~{estimate}</span>}
        <span className="table-col-count">{table.columns.length} cols</span>
      </button>
      {table.description && expanded && <p className="table-description">{table.description}</p>}
      {expanded && (
        <ul className="column-list">
          {table.columns.map((column) => (
            <ColumnRow column={column} key={column.name} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SchemaBrowser({
  schema,
  datasetId,
  onDatasetChange,
  onRefresh,
  refreshing,
  loading,
}: Props) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const datasets: DatasetSchema[] = schema?.datasets ?? [];
  const active = datasets.find((dataset) => dataset.id === datasetId) ?? datasets[0] ?? null;

  const filteredTables = useMemo(() => {
    if (!active) return [];
    const query = search.trim().toLowerCase();
    if (!query) return active.tables;
    return active.tables.filter((table) => {
      if (
        table.name.toLowerCase().includes(query) ||
        table.description.toLowerCase().includes(query)
      ) {
        return true;
      }
      return table.columns.some(
        (column) =>
          column.name.toLowerCase().includes(query) ||
          column.description.toLowerCase().includes(query) ||
          column.sample_values.some((value) => value.toLowerCase().includes(query)),
      );
    });
  }, [active, search]);

  function toggle(name: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  return (
    <section className="schema-browser">
      <div className="schema-toolbar">
        <div className="section-label">
          <Database size={13} /> Schema
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onRefresh}
          title="Refresh schema snapshot"
          disabled={refreshing || loading}
        >
          <RefreshCw size={14} className={refreshing ? "spin" : ""} />
        </button>
      </div>

      {datasets.length > 1 && (
        <label className="dataset-select">
          <span>Dataset</span>
          <select
            value={active?.id ?? ""}
            onChange={(event) => onDatasetChange(event.target.value)}
          >
            {datasets.map((dataset) => (
              <option value={dataset.id} key={dataset.id}>
                {dataset.id}
              </option>
            ))}
          </select>
        </label>
      )}

      {active && (
        <p className="dataset-description">{active.description}</p>
      )}

      <div className="schema-search">
        <Search size={14} />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tables and columns"
          aria-label="Search schema"
        />
        {search && (
          <button type="button" className="search-clear" onClick={() => setSearch("")}>
            Clear
          </button>
        )}
      </div>

      <div className="schema-list">
        {loading && (
          <div className="schema-skeleton">
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className="skeleton-line" />
            ))}
          </div>
        )}
        {!loading && !active && (
          <p className="schema-empty">
            Connect with a valid API key to browse the allowlisted schema.
          </p>
        )}
        {!loading && active && filteredTables.length === 0 && (
          <p className="schema-empty">No tables or columns match “{search}”.</p>
        )}
        {filteredTables.map((table) => (
          <TableItem
            table={table}
            key={table.name}
            expanded={search.trim().length > 0 || expanded.has(table.name)}
            onToggle={() => toggle(table.name)}
          />
        ))}
      </div>

      {active && (
        <p className="schema-footnote">
          <Lock size={11} />
          {active.tables.reduce(
            (count, table) => count + table.columns.filter((column) => column.sensitive).length,
            0,
          )}{" "}
          protected column(s) hidden from the model
          {active.refreshed_at && (
            <> · refreshed {new Date(active.refreshed_at).toLocaleTimeString()}</>
          )}
        </p>
      )}
    </section>
  );
}
