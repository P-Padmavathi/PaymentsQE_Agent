import { RAGKnowledgeBase } from "@/modules/rag/RAGKnowledgeBase";

export function RAGPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-slate-800">RAG Knowledge Base</h1>
        <p className="text-sm text-slate-500 mt-1">
          Upload ISO standards, rail specifications, regulatory documents, or client-specific rules.
          Documents are chunked and indexed in ChromaDB and automatically retrieved during agent runs.
        </p>
      </div>
      <RAGKnowledgeBase />
    </div>
  );
}
