import { api } from "@/lib/api";
import type { AgentRun, RunStatusResponse } from "@/types";

export async function createRun(prompt: string, label?: string): Promise<AgentRun> {
  return api.post<AgentRun>("/runs", { prompt, label });
}

export async function listRuns(): Promise<AgentRun[]> {
  return api.get<AgentRun[]>("/runs");
}

export async function getRun(runId: string): Promise<AgentRun> {
  return api.get<AgentRun>(`/runs/${runId}`);
}

export async function getRunStatus(runId: string): Promise<RunStatusResponse> {
  return api.get<RunStatusResponse>(`/runs/${runId}/status`);
}

export async function extendRun(runId: string, extraCount: number): Promise<AgentRun> {
  return api.post<AgentRun>(`/runs/${runId}/extend`, { extra_count: extraCount });
}

export async function replyRun(runId: string, refinement: string, label?: string): Promise<AgentRun> {
  return api.post<AgentRun>(`/runs/${runId}/reply`, { refinement, label });
}

export async function getThread(runId: string): Promise<AgentRun[]> {
  return api.get<AgentRun[]>(`/runs/${runId}/thread`);
}

export async function createStep1Run(prompt: string, label?: string): Promise<AgentRun> {
  return api.post<AgentRun>("/runs/step1", { prompt, label });
}

export async function approveRun(runId: string, approvedUserStory: string, label?: string, outputFormat?: string): Promise<AgentRun> {
  return api.post<AgentRun>(`/runs/${runId}/approve`, {
    approved_user_story: approvedUserStory,
    label,
    ...(outputFormat ? { output_format: outputFormat } : {}),
  });
}

export async function refineStep1Run(runId: string, refinement: string, label?: string): Promise<AgentRun> {
  return api.post<AgentRun>(`/runs/${runId}/refine-step1`, { refinement, label });
}
