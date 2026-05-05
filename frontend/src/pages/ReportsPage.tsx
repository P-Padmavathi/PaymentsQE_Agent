import { useState } from "react";
import type { AgentRun } from "@/types";
import { ReportList } from "@/modules/reports/ReportList";
import { ReportDetail } from "@/modules/reports/ReportDetail";
import { FileText } from "lucide-react";

export function ReportsPage() {
  const [selected, setSelected] = useState<AgentRun | null>(null);

  return (
    <div className="h-full grid grid-cols-[320px_1fr] gap-4">
      {/* Left panel */}
      <div className="overflow-y-auto">
        <ReportList onSelect={setSelected} selectedId={selected?.id} />
      </div>

      {/* Right panel */}
      <div className="min-w-0 overflow-hidden">
        {selected ? (
          <ReportDetail run={selected} />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-border bg-muted/30 p-8">
            <FileText className="w-10 h-10 text-muted-foreground mb-3" />
            <p className="text-sm font-medium text-foreground">Select a run</p>
            <p className="text-xs text-muted-foreground mt-1">
              Choose a run from the left panel to see its output.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
