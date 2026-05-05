import { api } from "@/lib/api";
import type { ProviderConfig, CreateProviderPayload } from "@/types";

export async function listProviders(): Promise<ProviderConfig[]> {
  return api.get<ProviderConfig[]>("/providers");
}

export async function createProvider(
  payload: CreateProviderPayload,
): Promise<ProviderConfig> {
  return api.post<ProviderConfig>("/providers", payload);
}

export async function updateProvider(
  id: string,
  payload: Partial<CreateProviderPayload>,
): Promise<ProviderConfig> {
  return api.put<ProviderConfig>(`/providers/${id}`, payload);
}

export async function deleteProvider(id: string): Promise<void> {
  return api.delete(`/providers/${id}`);
}

export async function validateProvider(id: string): Promise<{ ok: boolean; message: string }> {
  return api.post(`/providers/${id}/validate`, {});
}
