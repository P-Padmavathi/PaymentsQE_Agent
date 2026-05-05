import { CheckCircle2, XCircle, Clock, Loader2, MessageSquare, Zap, Download } from "lucide-react";
import type { AgentRun } from "@/types";
import { RunStatusBadge } from "@/modules/agent/RunStatusBadge";
import { formatDate, durationLabel } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface ReportDetailProps {
  run: AgentRun;
}

export function ReportDetail({ run }: ReportDetailProps) {
  function handleDownload() {
    const label = run.label ?? run.input.prompt.slice(0, 60);
    const content = [
      `Payments Rail QE Agent – Output`,
      `Run ID  : ${run.id}`,
      `Label   : ${run.label ?? "(none)"}`,
      `Created : ${run.createdAt}`,
      `Duration: ${run.execution?.durationMs != null ? `${run.execution.durationMs} ms` : "N/A"}`,
      `Status  : ${run.status}`,
      ``,
      `USER INPUT`,
      `══════════`,
      run.input.prompt,
      ``,
      `AGENT OUTPUT`,
      `════════════`,
      run.output ?? run.error ?? "(no output)",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-qe-${label.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="rounded-2xl border border-indigo-100 shadow-sm overflow-hidden h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30 shrink-0">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {run.label ?? run.input.prompt}
            </p>
            <p className="text-[11px] text-white/70">{formatDate(run.createdAt)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {run.status === "completed" && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownload}
              className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </Button>
          )}
          <RunStatusBadge status={run.status} />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto bg-gradient-to-br from-white via-white to-slate-50/80 p-5 space-y-5">
        {/* Input */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">User Input</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-lg px-4 py-3">
            <p className="text-sm font-mono text-slate-700">{run.input.prompt}</p>
          </div>
        </div>

        {/* Progress */}
        {(run.status === "queued" || run.status === "running") && (
          <div className="flex items-center gap-3 text-sm text-slate-600 bg-blue-50 rounded-lg px-4 py-3 border border-blue-100">
            {run.status === "queued" ? (
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-blue-500 shrink-0 animate-spin" />
            )}
            <span>{run.status === "queued" ? "Waiting in queue…" : "Agent is thinking…"}</span>
          </div>
        )}

        {/* Output */}
        {run.status === "completed" && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Agent Output</p>
            <div className="bg-emerald-50 border border-emerald-100 rounded-lg px-4 py-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
                  {run.output ?? "(no output)"}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Error */}
        {run.status === "failed" && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Error</p>
            <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-4">
              <div className="flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-sm text-red-700 font-mono">{run.error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Metadata */}
        <div className="border-t border-slate-100 pt-4 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Details</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <span className="text-slate-400">Run ID</span>
            <span className="font-mono text-slate-600 truncate">{run.id}</span>
            <span className="text-slate-400">Created</span>
            <span className="text-slate-600">{formatDate(run.createdAt)}</span>
            {run.execution?.durationMs != null && (
              <>
                <span className="text-slate-400">Duration</span>
                <span className="text-slate-600">{durationLabel(run.execution.durationMs)}</span>
              </>
            )}
            {run.providerConfigId && (
              <>
                <span className="text-slate-400">Provider</span>
                <span className="font-mono text-slate-600 truncate">{run.providerConfigId}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
