import { useEffect, useState } from "react";
import { RefreshCw, FileText, MessageSquare } from "lucide-react";
import type { AgentRun } from "@/types";
import { listRuns } from "./reports.service";
import { RunStatusBadge } from "@/modules/agent/RunStatusBadge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatDate, durationLabel } from "@/lib/utils";

interface ReportListProps {
  onSelect: (run: AgentRun) => void;
  selectedId?: string;
}

export function ReportList({ onSelect, selectedId }: ReportListProps) {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await listRuns();
      setRuns(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load runs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="w-6 h-6 text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-16 text-sm text-muted-foreground space-y-3">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  if (runs.length === 0) {
    return (
      <div className="text-center py-20 space-y-2">
        <FileText className="w-10 h-10 text-muted-foreground mx-auto" />
        <p className="text-sm font-medium text-foreground">No runs yet</p>
        <p className="text-xs text-muted-foreground">
          Go to Agent to run your first prompt.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pb-1">
        <span className="text-sm text-muted-foreground">
          {runs.length} run{runs.length !== 1 && "s"}
        </span>
        <Button variant="ghost" size="sm" onClick={load}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      <div className="space-y-1.5">
        {runs.map((run) => (
          <button
            key={run.id}
            onClick={() => onSelect(run)}
            className={`
              w-full text-left rounded-lg border px-4 py-3 transition-all cursor-pointer
              hover:border-primary/40 hover:bg-blue-50/50
              ${selectedId === run.id
                ? "border-primary bg-blue-50 shadow-sm"
                : "border-border bg-white"}
            `}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">
                  {run.label ?? run.input.prompt}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <MessageSquare className="w-3 h-3 text-slate-400 shrink-0" />
                  <p className="text-xs text-muted-foreground truncate font-mono">
                    {run.input.prompt}
                  </p>
                </div>
              </div>
              <RunStatusBadge status={run.status} />
            </div>

            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span>{formatDate(run.createdAt)}</span>
              {run.execution?.durationMs != null && (
                <span>{durationLabel(run.execution.durationMs)}</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
