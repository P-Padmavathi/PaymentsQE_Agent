import { api } from "@/lib/api";

export interface RagDocument {
  id: string;
  text: string;
  rag_type: "static" | "dynamic";
  source_file: string;
  rule_category: string;
  institution?: string;
  product?: string;
  version: string;
}

export interface UploadResult {
  chunks_added: number;
  rag_type: string;
  source_file: string;
}

export interface UploadOptions {
  rag_type: "static" | "dynamic";
  rule_category: string;
  institution: string;
  product: string;
  version: string;
}

export async function listRagDocuments(): Promise<RagDocument[]> {
  return api.get<RagDocument[]>("/rag/documents");
}

export async function uploadRagDocument(
  file: File,
  options: UploadOptions,
): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("rag_type", options.rag_type);
  form.append("rule_category", options.rule_category);
  form.append("institution", options.institution);
  form.append("product", options.product);
  form.append("version", options.version);
  return api.upload<UploadResult>("/rag/upload", form);
}

export async function deleteRagDocument(id: string): Promise<void> {
  await api.delete(`/rag/documents/${encodeURIComponent(id)}`);
}

export async function clearRagCollection(ragType: "static" | "dynamic"): Promise<{ rag_type: string; deleted_count: number }> {
  return api.delete(`/rag/documents/clear/${ragType}`);
}

export async function uploadRagDocumentByPath(
  filePath: string,
  options: UploadOptions,
): Promise<UploadResult> {
  return api.post<UploadResult>("/rag/upload-path", {
    file_path: filePath,
    rag_type: options.rag_type,
    rule_category: options.rule_category,
    institution: options.institution,
    product: options.product,
    version: options.version,
  });
}
