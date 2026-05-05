import { AgentRunForm } from "@/modules/agent/AgentRunForm";

export function AgentPage() {
  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto">
      <AgentRunForm />
    </div>
  );
}
