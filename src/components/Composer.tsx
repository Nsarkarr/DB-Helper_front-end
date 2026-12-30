import { useEffect, useRef } from "react";
import { ArrowUp, BarChart3, Code2, Loader2, Rows3, Table2 } from "lucide-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  includeSql: boolean;
  onIncludeSqlChange: (value: boolean) => void;
  format: "rows" | "table" | "chart";
  onFormatChange: (value: "rows" | "table" | "chart") => void;
  elapsed: number;
  disabled?: boolean;
}

const MAX_LENGTH = 1000;

export default function Composer({
  value,
  onChange,
  onSubmit,
  loading,
  includeSql,
  onIncludeSqlChange,
  format,
  onFormatChange,
  elapsed,
  disabled,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = "0px";
    area.style.height = `${Math.min(area.scrollHeight, 200)}px`;
  }, [value]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!loading && value.trim()) onSubmit();
    }
  }

  return (
    <div className="composer-shell">
      <div className={`composer ${loading ? "is-loading" : ""}`}>
        <textarea
          ref={ref}
          value={value}
          onChange={(event) => onChange(event.target.value.slice(0, MAX_LENGTH))}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question about your data…"
          rows={1}
          disabled={disabled}
          aria-label="Ask a question"
        />
        <div className="composer-actions">
          <div className="composer-options">
            <button
              type="button"
              className={`option-toggle ${includeSql ? "active" : ""}`}
              onClick={() => onIncludeSqlChange(!includeSql)}
              aria-pressed={includeSql}
              title="Include the generated SQL in the response"
            >
              <Code2 size={14} />
              Include SQL
            </button>
            <div className="mini-segmented" role="group" aria-label="Response shape">
              <button
                type="button"
                className={format === "rows" ? "active" : ""}
                onClick={() => onFormatChange("rows")}
                title="Raw rows"
              >
                <Rows3 size={13} /> Rows
              </button>
              <button
                type="button"
                className={format === "table" ? "active" : ""}
                onClick={() => onFormatChange("table")}
                title="Table shape"
              >
                <Table2 size={13} /> Table
              </button>
              <button
                type="button"
                className={format === "chart" ? "active" : ""}
                onClick={() => onFormatChange("chart")}
                title="Chart-ready shape"
              >
                <BarChart3 size={13} /> Chart
              </button>
            </div>
            {value.length > 800 && (
              <span className={`char-count ${value.length >= MAX_LENGTH ? "limit" : ""}`}>
                {value.length}/{MAX_LENGTH}
              </span>
            )}
          </div>
          <button
            type="button"
            className="send-button"
            onClick={onSubmit}
            disabled={loading || !value.trim() || disabled}
            aria-label="Ask"
          >
            {loading ? <Loader2 size={18} className="spin" /> : <ArrowUp size={18} />}
          </button>
        </div>
      </div>
      <div className="composer-hint">
        <span>
          <kbd>Enter</kbd> to ask · <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line
        </span>
        <span>{loading ? `Working for ${elapsed}s…` : "Read-only · allowlisted data only"}</span>
      </div>
    </div>
  );
}
