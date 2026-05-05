export type RunStatus = "queued" | "running" | "completed" | "failed" | "awaiting_approval" | "approved";

export interface LLMProvider {
  id: string;
  name: string;
  description: string;
  logo: string;
  models: string[];
}

export interface ProviderConfig {
  id: string;
  provider: string;
  label: string;
  model: string;
  baseUrl: string | null;
  apiKeyMasked: string;
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
}

export interface CreateProviderPayload {
  provider: string;
  label: string;
  model: string;
  baseUrl?: string | null;
  apiKey: string;
}

export interface AgentRun {
  id: string;
  label: string | null;
  createdAt: string;
  updatedAt: string;
  status: RunStatus;
  input: { prompt: string; label: string | null };
  providerConfigId: string | null;
  parentRunId: string | null;
  output: string | null;
  execution: {
    startedAt: string | null;
    endedAt: string | null;
    durationMs: number | null;
  } | null;
  error: string | null;
  step: number | null;
  approvedUserStory: string | null;
  step2RunId: string | null;
}

export interface RunStatusResponse {
  id: string;
  status: RunStatus;
}
