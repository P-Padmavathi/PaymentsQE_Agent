import { Clock, Loader2, CheckCircle2, XCircle } from "lucide-react";
import type { RunStatus } from "@/types";
import { Badge } from "@/components/ui/badge";

const config: Record<
  RunStatus,
  { label: string; variant: "default" | "info" | "success" | "destructive" | "warning"; icon: React.ElementType }
> = {
  queued: { label: "Queued", variant: "default", icon: Clock },
  running: { label: "Running", variant: "info", icon: Loader2 },
  completed: { label: "Completed", variant: "success", icon: CheckCircle2 },
  failed: { label: "Failed", variant: "destructive", icon: XCircle },
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const { label, variant, icon: Icon } = config[status] ?? config.queued;
  return (
    <Badge variant={variant}>
      <Icon className={`w-3 h-3 ${status === "running" ? "animate-spin" : ""}`} />
      {label}
    </Badge>
  );
}
