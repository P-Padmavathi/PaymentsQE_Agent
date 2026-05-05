import { useState, useEffect, useRef } from "react";
import {
  Upload, FileText, Trash2, Database, RefreshCw,
  CheckCircle2, AlertCircle, Loader2, BookOpen, Zap, ChevronDown, ChevronUp, Search, FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  listRagDocuments,
  uploadRagDocument,
  uploadRagDocumentByPath,
  deleteRagDocument,
  clearRagCollection,
  type RagDocument,
  type UploadOptions,
} from "./rag.service";

const RULE_CATEGORIES = [
  { value: "rail_spec",        label: "Rail Specification" },
  { value: "regulation",       label: "Regulation / Compliance" },
  { value: "iso_standard",     label: "ISO Standard" },
  { value: "error_patterns",   label: "Error & Exception Patterns" },
  { value: "settlement",       label: "Settlement & Timing" },
  { value: "qe_framework",     label: "QE Framework" },
  { value: "product_rules",    label: "Product Rules" },
  { value: "transaction_limits", label: "Transaction Limits" },
  { value: "cutoff_times",     label: "Cut-Off Times" },
  { value: "sla",              label: "Contractual SLAs" },
  { value: "screening",        label: "Screening Policies" },
  { value: "general",          label: "General" },
];

const RAG_TYPE_COLOR: Record<string, string> = {
  static:  "bg-violet-100 text-violet-700 border-violet-200",
  dynamic: "bg-amber-100  text-amber-700  border-amber-200",
};

function ChunkTableRow({ doc, idx, onDelete }: { doc: RagDocument; idx: number; onDelete: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm(`Delete chunk "${doc.id}"?\nThis cannot be undone.`)) return;
    setDeleting(true);
    try {
      await onDelete(doc.id);
    } finally {
      setDeleting(false);
    }
  }

  const isUserUploaded = doc.id.startsWith("upload_");
  const preview = doc.text.length > 120 ? doc.text.slice(0, 120) + "…" : doc.text;

  return (
    <>
      <tr className={`border-b border-slate-100 hover:bg-slate-50/60 transition-colors ${expanded ? "bg-indigo-50/30" : "bg-white"}`}>
        {/* # */}
        <td className="px-3 py-2.5 text-center text-xs text-slate-400 font-mono w-10">{idx + 1}</td>

        {/* RAG Type */}
        <td className="px-3 py-2.5 w-24">
          <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border ${RAG_TYPE_COLOR[doc.rag_type]}`}>
            {doc.rag_type}
          </span>
        </td>

        {/* Source File */}
        <td className="px-3 py-2.5 max-w-[130px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileText className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span className="text-xs text-slate-600 truncate font-mono" title={doc.source_file}>{doc.source_file}</span>
          </div>
        </td>

        {/* Category */}
        <td className="px-3 py-2.5 w-36">
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 rounded px-1.5 py-0.5">
            {doc.rule_category}
          </span>
        </td>

        {/* Institution */}
        <td className="px-3 py-2.5 w-28 text-xs">
          {doc.institution && doc.institution !== "DEFAULT" ? (
            <span className="text-blue-600 bg-blue-50 rounded px-1.5 py-0.5 border border-blue-100">{doc.institution}</span>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </td>

        {/* Product */}
        <td className="px-3 py-2.5 w-28 text-xs">
          {doc.product && doc.product !== "ALL" ? (
            <span className="text-teal-600 bg-teal-50 rounded px-1.5 py-0.5 border border-teal-100">{doc.product}</span>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </td>

        {/* Version */}
        <td className="px-3 py-2.5 w-14 text-xs text-slate-400 text-center font-mono">{doc.version}</td>

        {/* Text preview */}
        <td className="px-3 py-2.5 text-xs text-slate-500">
          <span className="line-clamp-2">{preview}</span>
        </td>

        {/* Actions */}
        <td className="px-3 py-2.5 w-16">
          <div className="flex items-center gap-1 justify-end">
            <button
              onClick={() => setExpanded((p) => !p)}
              className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              title="Preview full text"
            >
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {isUserUploaded && (
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                title="Delete chunk"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </td>
      </tr>

      {/* Expandable full text row */}
      {expanded && (
        <tr className="bg-indigo-50/20 border-b border-slate-100">
          <td colSpan={9} className="px-5 py-3">
            <p className="text-xs text-slate-600 leading-relaxed font-mono whitespace-pre-wrap">{doc.text}</p>
          </td>
        </tr>
      )}
    </>
  );
}

export function RAGKnowledgeBase() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Upload form state
  const [uploadMethod, setUploadMethod] = useState<"file" | "path">("file");
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePath, setFilePath] = useState("");
  const [ragType, setRagType] = useState<"static" | "dynamic">("static");
  const [ruleCategory, setRuleCategory] = useState("rail_spec");
  const [institution, setInstitution] = useState("DEFAULT");
  const [product, setProduct] = useState("ALL");
  const [version, setVersion] = useState("1.0");
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [clearing, setClearing] = useState<"static" | "dynamic" | null>(null);

  // Documents list state
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [filter, setFilter] = useState<"all" | "static" | "dynamic">("all");
  const [search, setSearch] = useState("");

  async function loadDocuments() {
    setLoadingDocs(true);
    try {
      const docs = await listRagDocuments();
      setDocuments(docs);
    } catch {
      // silently fail – backend may not have any docs yet
    } finally {
      setLoadingDocs(false);
    }
  }

  useEffect(() => { loadDocuments(); }, []);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) setSelectedFile(f);
  }

  async function handleUpload() {
    if (uploadMethod === "file" && !selectedFile) return;
    if (uploadMethod === "path" && !filePath.trim()) return;
    setUploading(true);
    setUploadMsg(null);
    try {
      const opts: UploadOptions = { rag_type: ragType, rule_category: ruleCategory, institution, product, version };
      let result;
      if (uploadMethod === "file") {
        result = await uploadRagDocument(selectedFile!, opts);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        result = await uploadRagDocumentByPath(filePath.trim(), opts);
        setFilePath("");
      }
      setUploadMsg({ ok: true, text: `✓ Added ${result.chunks_added} chunk${result.chunks_added !== 1 ? "s" : ""} from "${result.source_file}" to ${result.rag_type} RAG.` });
      await loadDocuments();
    } catch (err: unknown) {
      setUploadMsg({ ok: false, text: err instanceof Error ? err.message : "Upload failed." });
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    await deleteRagDocument(id);
    await loadDocuments();
  }

  async function handleClear(ragType: "static" | "dynamic") {
    const label = ragType === "static" ? "Static" : "Dynamic";
    if (!confirm(`Clear ALL uploaded documents from ${label} RAG?\nThis cannot be undone.`)) return;
    setClearing(ragType);
    try {
      const result = await clearRagCollection(ragType);
      await loadDocuments();
      setUploadMsg({ ok: true, text: `✓ Cleared ${result.deleted_count} chunk${result.deleted_count !== 1 ? "s" : ""} from ${label} RAG.` });
    } catch (err: unknown) {
      setUploadMsg({ ok: false, text: err instanceof Error ? err.message : `Failed to clear ${label} RAG.` });
    } finally {
      setClearing(null);
    }
  }

  const filteredDocs = documents.filter((d) => {
    if (filter !== "all" && d.rag_type !== filter) return false;
    if (search && !d.source_file.toLowerCase().includes(search.toLowerCase()) &&
        !d.rule_category.toLowerCase().includes(search.toLowerCase()) &&
        !d.text.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const staticCount  = documents.filter((d) => d.rag_type === "static").length;
  const dynamicCount = documents.filter((d) => d.rag_type === "dynamic").length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">

      {/* ── Stats bar ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-violet-100 bg-violet-50 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-violet-500 shrink-0" />
            <div>
              <p className="text-xs text-violet-500 font-semibold uppercase tracking-wider">Static RAG</p>
              <p className="text-xl font-bold text-violet-700">{staticCount} <span className="text-sm font-normal">chunks</span></p>
            </div>
          </div>
          {staticCount > 0 && (
            <button
              onClick={() => handleClear("static")}
              disabled={clearing === "static"}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-violet-600 border border-violet-200 bg-white hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors disabled:opacity-50"
              title="Clear all uploaded Static RAG documents"
            >
              {clearing === "static" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Clear All
            </button>
          )}
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Zap className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-xs text-amber-500 font-semibold uppercase tracking-wider">Dynamic RAG</p>
              <p className="text-xl font-bold text-amber-700">{dynamicCount} <span className="text-sm font-normal">chunks</span></p>
            </div>
          </div>
          {dynamicCount > 0 && (
            <button
              onClick={() => handleClear("dynamic")}
              disabled={clearing === "dynamic"}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-600 border border-amber-200 bg-white hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors disabled:opacity-50"
              title="Clear all uploaded Dynamic RAG documents"
            >
              {clearing === "dynamic" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* ── Upload card ─────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-indigo-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
            <Upload className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Upload Knowledge Document</p>
              <p className="text-[11px] text-white/70">PDF, DOCX, RTF, or TXT — added to Static or Dynamic RAG via ChromaDB</p>
          </div>
        </div>

        <div className="p-5 bg-gradient-to-br from-white via-white to-slate-50/80 space-y-4">

          {/* Method toggle */}
          <div className="flex gap-2">
            <button
              onClick={() => setUploadMethod("file")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                uploadMethod === "file"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-white text-slate-500 border-slate-200 hover:border-indigo-300"
              }`}
            >
              <Upload className="w-3.5 h-3.5" /> Upload File
            </button>
            <button
              onClick={() => setUploadMethod("path")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                uploadMethod === "path"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-white text-slate-500 border-slate-200 hover:border-indigo-300"
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" /> File Path
            </button>
          </div>

          {/* Drop zone — shown for file method */}
          {uploadMethod === "path" ? (
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">Server-side File Path</Label>
              <Input
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                placeholder="e.g. C:\Users\user\Documents\NACHA_2024.pdf"
                className="border-slate-200 text-sm font-mono"
              />
              <p className="text-[11px] text-slate-400">Enter the full path to a PDF, DOCX, or TXT file on the server machine.</p>
            </div>
          ) : (
          <>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl px-6 py-8 flex flex-col items-center gap-2 cursor-pointer transition-colors ${
              dragOver ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
            }`}
          >
            <Upload className={`w-8 h-8 ${dragOver ? "text-indigo-500" : "text-slate-300"}`} />
            {selectedFile ? (
              <div className="text-center">
                <p className="text-sm font-semibold text-indigo-700">{selectedFile.name}</p>
                <p className="text-xs text-slate-400">{(selectedFile.size / 1024).toFixed(1)} KB — click to change</p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-sm text-slate-500">Drag & drop a file here or <span className="text-indigo-600 font-semibold">browse</span></p>
                <p className="text-xs text-slate-400">Supported: PDF · DOCX · RTF · TXT · MD</p>
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.rtf,.txt,.md"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setSelectedFile(f); }}
          />
          </>
          )}

          {/* Metadata form */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">RAG Type</Label>
              <Select
                value={ragType}
                onChange={(e) => setRagType(e.target.value as "static" | "dynamic")}
                className="border-slate-200 text-sm"
              >
                <option value="static">Static RAG (universal rail / ISO / regulation)</option>
                <option value="dynamic">Dynamic RAG (client / product / config)</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">Rule Category</Label>
              <Select
                value={ruleCategory}
                onChange={(e) => setRuleCategory(e.target.value)}
                className="border-slate-200 text-sm"
              >
                {RULE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
            </div>

            {ragType === "dynamic" && (
              <>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-600">Institution ID</Label>
                  <Input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="e.g. BANK_ZA_001"
                    className="border-slate-200 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-600">Product</Label>
                  <Input
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    placeholder="e.g. DOMESTIC_EFT_CREDIT"
                    className="border-slate-200 text-sm"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-600">Version</Label>
              <Input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0"
                className="border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Upload message */}
          {uploadMsg && (
            <div className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm border ${
              uploadMsg.ok
                ? "bg-emerald-50 border-emerald-100 text-emerald-800"
                : "bg-red-50 border-red-100 text-red-700"
            }`}>
              {uploadMsg.ok
                ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
              {uploadMsg.text}
            </div>
          )}

          {/* Upload button */}
          <div className="flex justify-end">
            <Button
              onClick={handleUpload}
              disabled={(uploadMethod === "file" ? !selectedFile : !filePath.trim()) || uploading}
              className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold border-0 shadow-sm"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? "Uploading…" : "Add to Knowledge Base"}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Documents list ───────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-indigo-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
              <Database className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Knowledge Base Chunks</p>
              <p className="text-[11px] text-white/70">{documents.length} total · {filteredDocs.length} shown</p>
            </div>
          </div>
          <button
            onClick={loadDocuments}
            disabled={loadingDocs}
            className="p-1.5 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDocs ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="bg-gradient-to-br from-white via-white to-slate-50/80 p-4 space-y-3">
          {/* Filter / search bar */}
          <div className="flex gap-2 flex-wrap">
            <div className="flex gap-1">
              {(["all", "static", "dynamic"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors capitalize ${
                    filter === t
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by filename, category, or content…"
                className="border-slate-200 text-xs h-8 pl-8"
              />
            </div>
          </div>

          {/* Table */}
          {loadingDocs ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">
              {documents.length === 0 ? "No documents yet — upload one above." : "No chunks match the current filter."}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center w-10">#</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-24">Type</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Source File</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-36">Category</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-28">Institution</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-28">Product</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-14 text-center">Ver</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Text Preview</th>
                    <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 w-16 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.map((doc, idx) => (
                    <ChunkTableRow key={doc.id} doc={doc} idx={idx} onDelete={handleDelete} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
