import { api } from "@/lib/api";
import type { AgentRun } from "@/types";

export async function listRuns(): Promise<AgentRun[]> {
  return api.get<AgentRun[]>("/runs");
}

export async function getRun(runId: string): Promise<AgentRun> {
  return api.get<AgentRun>(`/runs/${runId}`);
}
