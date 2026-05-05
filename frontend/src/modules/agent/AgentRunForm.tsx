import { useState, useEffect, useCallback, useRef, type ChangeEvent } from "react";
import {
  Play, AlertCircle, Loader2, CheckCircle2,
  ArrowRight, Bot, MessageSquare, Zap, Plus,
  Cpu, Wifi, BrainCircuit, Sparkles, Download, PlusCircle, ChevronDown, ChevronUp,
  SendHorizonal, User, ClipboardCheck, Pencil, CheckCheck, FileText,
  Lock, LockOpen, ShieldCheck,
} from "lucide-react";
import type { AgentRun } from "@/types";
import { useProviders } from "@/context/ProvidersContext";
import { createRun as _createRun, getRun, getRunStatus, extendRun, replyRun, createStep1Run, approveRun, refineStep1Run } from "./agent.service";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNavigate } from "react-router-dom";


type Phase = "input" | "running" | "reviewing" | "approving" | "done";

/** Returns true only when the agent output contains actual QE artefacts
 *  (User Story + Acceptance Criteria + Test Scenarios).
 *  Rejection / clarification responses from the agent do NOT contain these. */
function isQEOutput(output: string | null | undefined): boolean {
  if (!output) return false;
  const lower = output.toLowerCase();
  return (
    (lower.includes("user story") || lower.includes("as a ")) &&
    (lower.includes("acceptance criteria") || lower.includes("test scenario"))
  );
}

const PROGRESS_STEPS = [
  { icon: Zap,         label: "Initializing agent…",       delay: 0 },
  { icon: Wifi,        label: "Connecting to LLM…",         delay: 600 },
  { icon: Cpu,         label: "Processing your prompt…",    delay: 1400 },
  { icon: BrainCircuit, label: "Waiting for response…",     delay: 2400 },
  { icon: Sparkles,    label: "Almost there…",              delay: 4000 },
];

function ProgressCard({ run, onViewReports }: { run: AgentRun; onViewReports: () => void }) {
  const [stepIdx, setStepIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    // schedule step advances
    PROGRESS_STEPS.forEach((step, i) => {
      if (i === 0) return;
      const t = setTimeout(() => setStepIdx(i), step.delay);
      timerRef.current.push(t);
    });
    return () => {
      timerRef.current.forEach(clearTimeout);
      timerRef.current = [];
    };
  }, []);

  const currentStep = PROGRESS_STEPS[stepIdx];
  const StepIcon = currentStep.icon;

  return (
    <div className="rounded-2xl border border-indigo-100 shadow-md overflow-hidden w-full">
      {/* Header */}
      <div className="px-6 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
            <Loader2 className="w-4 h-4 text-white animate-spin" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Agent Running</p>
            <p className="text-[11px] text-white/70">Please wait while the agent processes your request</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onViewReports}
          className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white"
        >
          Reports
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Body */}
      <div className="bg-gradient-to-br from-white via-white to-slate-50/80 p-8 flex flex-col items-center gap-8">
        {/* Animated ring */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <svg className="absolute inset-0 w-full h-full animate-spin" viewBox="0 0 96 96">
            <circle cx="48" cy="48" r="44" fill="none" stroke="#e2e8f0" strokeWidth="4" />
            <circle
              cx="48" cy="48" r="44" fill="none"
              stroke="url(#grad)" strokeWidth="4"
              strokeDasharray="276" strokeDashoffset="207"
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#7c3aed" />
              </linearGradient>
            </defs>
          </svg>
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-lg">
            <StepIcon className="w-6 h-6 text-white" />
          </div>
        </div>

        {/* Status label */}
        <div className="text-center space-y-1">
          <p className="text-base font-semibold text-slate-800">{currentStep.label}</p>
          <p className="text-sm text-muted-foreground font-mono">
            "{run.input.prompt}"
          </p>
        </div>

        {/* Step dots */}
        <div className="flex items-center gap-2">
          {PROGRESS_STEPS.map((_, i) => (
            <div
              key={i}
              className={`rounded-full transition-all duration-500 ${
                i < stepIdx
                  ? "w-2 h-2 bg-primary"
                  : i === stepIdx
                  ? "w-3 h-3 bg-primary shadow-sm shadow-primary/40"
                  : "w-2 h-2 bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Step list */}
        <div className="w-full max-w-sm space-y-2">
          {PROGRESS_STEPS.slice(0, stepIdx + 1).map((step, i) => {
            const Icon = step.icon;
            const isActive = i === stepIdx;
            return (
              <div
                key={i}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all duration-300 ${
                  isActive
                    ? "bg-blue-50 border border-blue-100"
                    : "bg-slate-50"
                }`}
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                  isActive ? "bg-primary" : "bg-emerald-500"
                }`}>
                  {isActive ? (
                    <Loader2 className="w-3 h-3 text-white animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3 text-white" />
                  )}
                </div>
                <span className={`text-sm ${isActive ? "text-blue-700 font-medium" : "text-slate-500"}`}>
                  {step.label}
                </span>
                {isActive && <Icon className="w-3.5 h-3.5 text-blue-400 ml-auto animate-pulse" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ScenarioExtender({
  parentRun,
  onExtended,
}: {
  parentRun: AgentRun;
  onExtended: (child: AgentRun, output: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(5);
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "error">("idle");
  const [childRun, setChildRun] = useState<AgentRun | null>(null);
  const [additionalOutput, setAdditionalOutput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isTerminal = (s: string) => s === "completed" || s === "failed";

  async function handleGenerate() {
    setPhase("running");
    setErrorMsg("");
    try {
      const child = await extendRun(parentRun.id, count);
      setChildRun(child);

      // Poll until terminal
      pollRef.current = setInterval(async () => {
        try {
          const status = await getRunStatus(child.id);
          if (isTerminal(status.status)) {
            clearInterval(pollRef.current!);
            const full = await getRun(child.id);
            setChildRun(full);
            if (full.status === "completed" && full.output) {
              setAdditionalOutput(full.output);
              setPhase("done");
              onExtended(full, full.output);
            } else {
              setErrorMsg(full.error ?? "Extension run failed.");
              setPhase("error");
            }
          }
        } catch {
          /* keep polling */
        }
      }, 1000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start extension.");
      setPhase("error");
    }
  }

  // Cleanup interval on unmount
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  function handleDownloadExtra() {
    if (!additionalOutput) return;
    const content = [
      `Payments Rail QE Agent – Additional Scenarios`,
      `Parent Run ID : ${parentRun.id}`,
      `Extension Run : ${childRun?.id ?? ""}`,
      `Requested     : +${count} scenarios`,
      ``,
      `ORIGINAL USER INPUT`,
      `═══════════════════`,
      parentRun.input.prompt,
      ``,
      `ADDITIONAL TEST SCENARIOS`,
      `═════════════════════════`,
      additionalOutput,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-qe-extra-scenarios-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-xl border border-indigo-100 overflow-hidden mt-4">
      {/* Toggle header */}
      <button
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between px-5 py-3 bg-indigo-50 hover:bg-indigo-100 transition-colors text-left"
      >
        <div className="flex items-center gap-2.5">
          <PlusCircle className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-semibold text-indigo-700">Need more scenarios?</span>
          <span className="text-xs text-indigo-400">Human-in-the-loop extension</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-indigo-400" /> : <ChevronDown className="w-4 h-4 text-indigo-400" />}
      </button>

      {open && (
        <div className="px-5 py-4 bg-white space-y-4">
          {/* Count input + generate */}
          {phase !== "done" && (
            <div className="flex items-end gap-3">
              <div className="space-y-1 w-44">
                <Label className="text-xs font-semibold text-slate-600">
                  Additional scenarios
                </Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value))))}
                  className="border-slate-200 text-sm"
                  disabled={phase === "running"}
                />
                <p className="text-[10px] text-slate-400">Mix of Positive, Negative, Boundary &amp; Regulatory</p>
              </div>
              <Button
                onClick={handleGenerate}
                disabled={phase === "running"}
                className="gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold border-0 shadow-sm mb-5"
              >
                {phase === "running" ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
                ) : (
                  <><Sparkles className="w-4 h-4" /> Generate</>
                )}
              </Button>
            </div>
          )}

          {/* Running indicator */}
          {phase === "running" && (
            <div className="flex items-center gap-2.5 text-sm text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Agent is generating {count} additional scenarios…
            </div>
          )}

          {/* Error */}
          {phase === "error" && (
            <div className="flex items-center gap-2.5 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-4 py-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          {/* Result */}
          {phase === "done" && additionalOutput && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    Additional Scenarios (+{count})
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadExtra}
                  className="gap-1.5 text-slate-600 border-slate-200 hover:bg-slate-50 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </Button>
              </div>
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-5 py-4 max-h-96 overflow-y-auto">
                <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-mono">
                  {additionalOutput}
                </p>
              </div>
              {/* Allow requesting more */}
              <button
                onClick={() => { setPhase("idle"); setAdditionalOutput(""); setCount(5); }}
                className="text-xs text-indigo-500 hover:text-indigo-700 underline"
              >
                Request more scenarios again
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Step1ReviewCard — QA lead reviews / edits User Story then approves
// ─────────────────────────────────────────────────────────────────────────────

function Step1ReviewCard({
  run,
  submitting,
  onApprove,
  onNewRun,
  onRefined,
}: {
  run: AgentRun;
  submitting: boolean;
  onApprove: (editedUserStory: string) => void;
  onNewRun: () => void;
  onRefined: (newRun: AgentRun) => void;
}) {
  const [editedUS, setEditedUS] = useState(run.output ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const [refineOpen, setRefineOpen] = useState(false);
  const [refineInstruction, setRefineInstruction] = useState("");
  const [refinePhase, setRefinePhase] = useState<"idle" | "running" | "error">("idle");
  const [refineError, setRefineError] = useState("");
  const refineRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (refineRef.current) clearInterval(refineRef.current); }, []);

  async function handleRefineWithAI() {
    if (!refineInstruction.trim()) return;
    setRefinePhase("running");
    setRefineError("");
    try {
      const refineRun = await refineStep1Run(run.id, refineInstruction.trim());
      refineRef.current = setInterval(async () => {
        try {
          const status = await getRunStatus(refineRun.id);
          if (status.status === "awaiting_approval") {
            clearInterval(refineRef.current!);
            const full = await getRun(refineRun.id);
            setRefinePhase("idle");
            setRefineInstruction("");
            setRefineOpen(false);
            onRefined(full);
          } else if (status.status === "failed") {
            clearInterval(refineRef.current!);
            const full = await getRun(refineRun.id);
            setRefinePhase("error");
            setRefineError(full.error ?? "Refinement failed.");
          }
        } catch { /* keep polling */ }
      }, 1000);
    } catch (err) {
      setRefinePhase("error");
      setRefineError(err instanceof Error ? err.message : "Failed to start refinement.");
    }
  }

  function handleDownload() {
    const blob = new Blob([editedUS], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `user-story-${run.id.slice(-6)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="w-full rounded-2xl border border-amber-200 shadow-md overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-500 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
            <ClipboardCheck className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Step 1 — User Story Ready for Review</p>
            <p className="text-[11px] text-white/75">Review and optionally edit before approving for test scenario generation</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleDownload}
            className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white text-xs">
            <Download className="w-3.5 h-3.5" /> Download
          </Button>
          <Button variant="outline" size="sm" onClick={onNewRun}
            className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white text-xs">
            New Run
          </Button>
        </div>
      </div>

      {/* Step indicator */}
      <div className="flex items-center bg-amber-50 border-b border-amber-100 px-5 py-2 gap-6 text-[11px] font-semibold uppercase tracking-wider">
        <div className="flex items-center gap-1.5 text-amber-600">
          <div className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-bold">1</div>
          User Story
          <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />
        </div>
        <ArrowRight className="w-3 h-3 text-slate-300" />
        <div className="flex items-center gap-1.5 text-slate-400">
          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center text-[10px] font-bold">2</div>
          Test Scenarios
        </div>
      </div>

      {/* Body */}
      <div className="bg-white p-5 space-y-4">
        {/* Original input echo */}
        <div className="flex items-start gap-2 bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
          <FileText className="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Payment Flow Input</p>
            <p className="text-sm font-mono text-slate-600">{run.input.prompt}</p>
          </div>
        </div>

        {/* User Story — view or edit */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Generated User Story</p>
            </div>
            <button
              onClick={() => setIsEditing(p => !p)}
              className="flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-700 transition-colors"
            >
              <Pencil className="w-3 h-3" />
              {isEditing ? "Done Editing" : "Edit"}
            </button>
          </div>

          {isEditing ? (
            <textarea
              value={editedUS}
              onChange={e => setEditedUS(e.target.value)}
              rows={20}
              className="w-full font-mono text-sm text-slate-800 bg-amber-50 border border-amber-200 rounded-xl p-4 resize-y focus:outline-none focus:ring-2 focus:ring-amber-300"
            />
          ) : (
            <div className="bg-amber-50 border border-amber-100 rounded-xl px-5 py-4 max-h-[55vh] overflow-y-auto">
              <p className="text-sm font-mono text-slate-800 whitespace-pre-wrap leading-relaxed">{editedUS}</p>
            </div>
          )}
        </div>

        {/* Refine with AI */}
        <div className="rounded-xl border border-indigo-100 overflow-hidden">
          <button
            onClick={() => setRefineOpen(p => !p)}
            className="w-full flex items-center justify-between px-4 py-3 bg-indigo-50 hover:bg-indigo-100 transition-colors text-left"
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              <span className="text-sm font-semibold text-indigo-700">Refine with AI</span>
              <span className="text-xs text-indigo-400">Ask the agent to revise the User Story</span>
            </div>
            {refineOpen ? <ChevronUp className="w-4 h-4 text-indigo-400" /> : <ChevronDown className="w-4 h-4 text-indigo-400" />}
          </button>
          {refineOpen && (
            <div className="px-4 py-4 bg-white space-y-3">
              <div className="flex items-end gap-3">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs font-semibold text-slate-600">Refinement instruction</Label>
                  <Input
                    value={refineInstruction}
                    onChange={e => setRefineInstruction(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && refinePhase !== "running" && refineInstruction.trim()) handleRefineWithAI(); }}
                    placeholder="e.g. Focus on SWIFT correspondent banking rules and add FinSurv thresholds"
                    disabled={refinePhase === "running"}
                    className="border-slate-200 text-sm font-mono"
                  />
                </div>
                <Button
                  onClick={handleRefineWithAI}
                  disabled={!refineInstruction.trim() || refinePhase === "running"}
                  className="gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border-0 shadow-sm mb-5"
                >
                  {refinePhase === "running" ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Refining…</>
                  ) : (
                    <><Sparkles className="w-4 h-4" /> Refine</>
                  )}
                </Button>
              </div>
              {refinePhase === "running" && (
                <div className="flex items-center gap-2.5 text-sm text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg px-4 py-2.5">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  Agent is regenerating the User Story…
                </div>
              )}
              {refinePhase === "error" && (
                <div className="flex items-center gap-2.5 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-4 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {refineError}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Approval CTA */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100">
          <p className="text-xs text-slate-400 max-w-sm">
            Review the User Story above. Edit if needed, then click <strong>Approve</strong> to generate test scenarios.
          </p>
          <Button
            onClick={() => onApprove(editedUS)}
            disabled={!editedUS.trim() || submitting}
            className="gap-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white border-0 shadow-sm font-semibold px-6"
          >
            {submitting
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</>
              : <><CheckCheck className="w-4 h-4" /> Approve &amp; Generate Test Scenarios</>
            }
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ConversationThread — multi-turn iterative refinement UI
// ─────────────────────────────────────────────────────────────────────────────

function TurnBubble({ run, turnNumber }: { run: AgentRun; turnNumber: number }) {
  const [expanded, setExpanded] = useState(true);
  const isQE = isQEOutput(run.output);

  function handleDownload() {
    const content = [
      `Payments Rail QE Agent — Turn ${turnNumber}`,
      `Run ID  : ${run.id}`,
      `Status  : ${run.status}`,
      ``,
      `USER INPUT`,
      `══════════`,
      run.input.prompt.startsWith("__REPLY__:") ? run.input.prompt.split(":").slice(2).join(":") : run.input.prompt,
      ``,
      `AGENT RESPONSE`,
      `══════════════`,
      run.output ?? run.error ?? "(no output)",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-qe-turn${turnNumber}-${run.id.slice(-6)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const displayPrompt = run.input.prompt.startsWith("__REPLY__:")
    ? run.input.prompt.split(":").slice(2).join(":")
    : run.input.prompt;

  return (
    <div className="space-y-2">
      {/* User bubble */}
      <div className="flex items-start gap-3 justify-end">
        <div className="max-w-[85%] bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm">
          <p className="text-sm font-mono leading-relaxed">{displayPrompt}</p>
        </div>
        <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
          <User className="w-3.5 h-3.5 text-indigo-600" />
        </div>
      </div>

      {/* Agent bubble */}
      <div className="flex items-start gap-3">
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shrink-0 mt-0.5">
          <Bot className="w-3.5 h-3.5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          {run.status === "queued" || run.status === "running" ? (
            <div className="bg-slate-100 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Agent is thinking…
            </div>
          ) : run.status === "completed" && run.output ? (
            <div className="bg-white border border-slate-100 rounded-2xl rounded-tl-sm shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-slate-50 bg-slate-50/60">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-500" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Turn {turnNumber}
                    {isQE ? " — QE Artefacts" : " — Agent Response"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleDownload}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                    title="Download this turn"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setExpanded(p => !p)}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              {expanded && (
                <div className="px-4 py-3 max-h-[60vh] overflow-y-auto">
                  <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-mono">
                    {run.output}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-red-50 border border-red-100 rounded-2xl rounded-tl-sm px-4 py-3">
              <p className="text-sm text-red-700 font-mono">{run.error ?? "Run failed."}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConversationThread({
  rootRun,
  savedUserStory,
  onNewRun,
  onViewReports,
}: {
  rootRun: AgentRun;
  savedUserStory: string | null;
  onNewRun: () => void;
  onViewReports: () => void;
}) {
  const [turns, setTurns] = useState<AgentRun[]>([rootRun]);
  const [refinement, setRefinement] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyError, setReplyError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Approval / close state
  const [approvalState, setApprovalState] = useState<"open" | "approved">("open");
  const [approvedAt, setApprovedAt] = useState<Date | null>(null);
  const [artifactVersion] = useState(() => `v1.0-${Date.now().toString(36).toUpperCase()}`);
  const [showReopenForm, setShowReopenForm] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenError, setReopenError] = useState("");

  // Approval modal state
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [modalApproverName, setModalApproverName] = useState("");
  const [modalComments, setModalComments] = useState("");
  const [modalAck, setModalAck] = useState(false);
  const [modalErrors, setModalErrors] = useState<{ name?: string; ack?: string }>({});
  const [approverName, setApproverName] = useState("");
  const [approvalComments, setApprovalComments] = useState("");

  // Scroll to bottom whenever turns change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

  // Poll the latest (pending) turn
  useEffect(() => {
    const last = turns[turns.length - 1];
    if (!last || last.status === "completed" || last.status === "failed") return;

    pollRef.current = setInterval(async () => {
      try {
        const status = await getRunStatus(last.id);
        if (status.status === "completed" || status.status === "failed") {
          clearInterval(pollRef.current!);
          const full = await getRun(last.id);
          setTurns(prev => prev.map(t => t.id === full.id ? full : t));
        }
      } catch { /* keep polling */ }
    }, 1000);

    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [turns]);

  async function handleReply() {
    if (!refinement.trim()) return;
    const lastCompleted = [...turns].reverse().find(t => t.status === "completed");
    if (!lastCompleted) return;
    setSubmitting(true);
    setReplyError("");
    try {
      const child = await replyRun(lastCompleted.id, refinement.trim());
      setTurns(prev => [...prev, child]);
      setRefinement("");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "Failed to send reply.");
    } finally {
      setSubmitting(false);
    }
  }

  const lastTurn = turns[turns.length - 1];
  const isWaiting = lastTurn?.status === "queued" || lastTurn?.status === "running";
  const lastCompleted = [...turns].reverse().find(t => t.status === "completed");

  // True once any turn has produced QE artefacts — stays true for the lifetime
  // of this thread so the button is never hidden after a refinement reply.
  const hasEverSeenQEOutput = turns.some(t => t.status === "completed" && isQEOutput(t.output));

  // Resolved User Story: prefer the value saved at approval time (always
  // present in-session), fall back to what the backend returned on the run
  // record (populated after the DB patch lands).
  const resolvedUserStory = savedUserStory ?? rootRun.approvedUserStory ?? "(User Story not available)";

  function handleDownloadAll() {
    const lines: string[] = [
      `Payments Rail QE Agent — All Artifacts`,
      `Run ID : ${rootRun.id}`,
      `Date   : ${new Date().toLocaleString()}`,
      ``,
    ];

    // ── Section 1: User Story & Acceptance Criteria ──────────────────────
    lines.push(
      `${'═'.repeat(60)}`,
      `SECTION 1 — USER STORY & ACCEPTANCE CRITERIA`,
      `${'═'.repeat(60)}`,
      ``,
      resolvedUserStory,
      ``,
    );

    // ── Section 2: Test Scenarios (all completed turns) ───────────────────
    lines.push(
      `${'═'.repeat(60)}`,
      `SECTION 2 — TEST SCENARIOS`,
      `${'═'.repeat(60)}`,
      ``,
    );
    const completedTurns = turns.filter(t => t.status === "completed" && t.output);
    if (completedTurns.length === 0) {
      lines.push("(No completed scenario output yet)", "");
    } else {
      completedTurns.forEach((t, i) => {
        const prompt = t.input.prompt.startsWith("__REPLY__:")
          ? t.input.prompt.split(":").slice(2).join(":")
          : t.input.prompt;
        if (completedTurns.length > 1) {
          lines.push(`── Turn ${i + 1} ${i === 0 ? "(Initial)" : "(Refinement)"}`, `Prompt: ${prompt}`, "");
        }
        lines.push(t.output!, "");
      });
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-qe-all-artifacts-${rootRun.id.slice(-6)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openApprovalModal() {
    setModalApproverName("");
    setModalComments("");
    setModalAck(false);
    setModalErrors({});
    setShowApprovalModal(true);
  }

  function handleConfirmApproval() {
    const errors: { name?: string; ack?: string } = {};
    if (!modalApproverName.trim()) errors.name = "Approver name is required.";
    if (!modalAck) errors.ack = "You must acknowledge before approving.";
    if (Object.keys(errors).length > 0) { setModalErrors(errors); return; }
    setApproverName(modalApproverName.trim());
    setApprovalComments(modalComments.trim());
    setApprovalState("approved");
    setApprovedAt(new Date());
    setShowApprovalModal(false);
    setShowReopenForm(false);
  }

  function handleDownloadFinalArtifacts() {
    const signOff = [
      ``,
      `${'═'.repeat(60)}`,
      `APPROVAL SIGN-OFF`,
      `${'═'.repeat(60)}`,
      ``,
      `Approved By      : ${approverName}`,
      `Approved At      : ${approvedAt?.toISOString() ?? ""}`,
      `Artifact Version : ${artifactVersion}`,
      `Run ID           : ${rootRun.id}`,
      ``,
      approvalComments
        ? `Comments:\n${approvalComments}`
        : `Comments        : (none)`,
      ``,
      `Acknowledgment   : I confirm this content is complete and audit-ready.`,
    ].join("\n");

    // ── Document 1: User Story & Acceptance Criteria ──────────────────────
    const doc1Lines = [
      `Payments Rail QE Agent — USER STORY & ACCEPTANCE CRITERIA`,
      `Artifact Version : ${artifactVersion}`,
      `Approved By      : ${approverName}`,
      `Approved At      : ${approvedAt?.toISOString() ?? ""}`,
      `Run ID           : ${rootRun.id}`,
      ``,
      `${'═'.repeat(60)}`,
      `USER STORY & ACCEPTANCE CRITERIA`,
      `${'═'.repeat(60)}`,
      ``,
      resolvedUserStory,
      signOff,
    ];
    triggerDownload(
      doc1Lines.join("\n"),
      `payments-qe-user-story-APPROVED-${artifactVersion}-${rootRun.id.slice(-6)}.txt`,
    );

    // ── Document 2: Test Scenarios ────────────────────────────────────────
    const doc2Lines = [
      `Payments Rail QE Agent — TEST SCENARIOS`,
      `Artifact Version : ${artifactVersion}`,
      `Approved By      : ${approverName}`,
      `Approved At      : ${approvedAt?.toISOString() ?? ""}`,
      `Run ID           : ${rootRun.id}`,
      ``,
      `${'═'.repeat(60)}`,
      `TEST SCENARIOS`,
      `${'═'.repeat(60)}`,
      ``,
    ];
    const completedTurns = turns.filter(t => t.status === "completed" && t.output);
    completedTurns.forEach((t, i) => {
      const prompt = t.input.prompt.startsWith("__REPLY__:")
        ? t.input.prompt.split(":").slice(2).join(":")
        : t.input.prompt;
      if (completedTurns.length > 1) {
        doc2Lines.push(`── Turn ${i + 1} ${i === 0 ? "(Initial)" : "(Refinement)"}`, `Prompt: ${prompt}`, "");
      }
      doc2Lines.push(t.output!, "");
    });
    doc2Lines.push(signOff);
    triggerDownload(
      doc2Lines.join("\n"),
      `payments-qe-test-scenarios-APPROVED-${artifactVersion}-${rootRun.id.slice(-6)}.txt`,
    );
  }

  function triggerDownload(content: string, filename: string) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleReopenSubmit() {
    if (!reopenReason.trim()) {
      setReopenError("Please provide a reason to reopen.");
      return;
    }
    setApprovalState("open");
    setApprovedAt(null);
    setShowReopenForm(false);
    setReopenReason("");
    setReopenError("");
  }

  return (
    <div className="flex flex-col w-full h-full min-h-0 rounded-2xl border border-indigo-100 shadow-md overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
            <MessageSquare className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Conversation Thread</p>
            <p className="text-[11px] text-white/70">{turns.length} turn{turns.length !== 1 ? "s" : ""} · Iterative Refinement</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleDownloadAll}
            className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white text-xs">
            <Download className="w-3.5 h-3.5" /> Download All
          </Button>
          <Button variant="outline" size="sm" onClick={onViewReports}
            className="gap-1.5 text-white border-white/30 bg-white/10 hover:bg-white/20 hover:text-white">
            All Reports <ArrowRight className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" onClick={onNewRun}
            className="gap-1.5 bg-white text-slate-800 hover:bg-white/90 font-semibold border-0 shadow-sm">
            <Plus className="w-3.5 h-3.5" /> New Run
          </Button>
        </div>
      </div>

      {/* Thread scroll area */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-gradient-to-b from-slate-50/50 to-white min-h-0">
        {turns.map((turn, idx) => (
          <TurnBubble key={turn.id} run={turn} turnNumber={idx + 1} />
        ))}

        {/* Extend scenarios panel — shown once QE artefacts exist, retained across refinement turns */}
        {hasEverSeenQEOutput && lastCompleted && !isWaiting && (
          <ScenarioExtender
            parentRun={lastCompleted}
            onExtended={() => {}}
          />
        )}

        <div ref={bottomRef} />
      </div>

      {/* Reply input bar / Approval panel */}
      <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 space-y-2">

        {approvalState === "approved" ? (
          /* ── Approved / Frozen state ──────────────────────────────────── */
          <div className="space-y-2">
            {/* Approval banner */}
            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-emerald-800">
                    APPROVED &amp; CLOSED — {artifactVersion}
                  </p>
                  <p className="text-[10px] text-emerald-600">
                    Approved by <strong>{approverName}</strong> · {approvedAt?.toLocaleString()} · Content frozen
                  </p>
                  {approvalComments && (
                    <p className="text-[10px] text-emerald-700 italic mt-0.5">"{approvalComments}"</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleDownloadFinalArtifacts}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-0 shadow-sm text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Final Artifacts
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { setShowReopenForm(p => !p); setReopenError(""); }}
                  className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50 text-xs"
                >
                  <LockOpen className="w-3.5 h-3.5" />
                  Reopen
                </Button>
              </div>
            </div>

            {/* Reopen form */}
            {showReopenForm && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 space-y-2">
                <p className="text-xs font-semibold text-amber-800">
                  Reason for reopening (required):
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    value={reopenReason}
                    onChange={e => { setReopenReason(e.target.value); setReopenError(""); }}
                    placeholder="e.g. New SARB threshold published — need to update scenario TC-07…"
                    className="border-amber-300 text-sm font-mono bg-white"
                  />
                  <Button
                    onClick={handleReopenSubmit}
                    className="gap-1.5 bg-amber-500 hover:bg-amber-600 text-white border-0 font-semibold text-xs shrink-0"
                  >
                    <LockOpen className="w-3.5 h-3.5" />
                    Reopen Session
                  </Button>
                </div>
                {reopenError && (
                  <p className="text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> {reopenError}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          /* ── Open / Review mode ───────────────────────────────────────── */
          <>
            {replyError && (
              <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {replyError}
              </div>
            )}
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <Input
                  value={refinement}
                  onChange={e => setRefinement(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !isWaiting && !submitting) handleReply(); }}
                  placeholder={isWaiting ? "Waiting for agent…" : "Refine the output — e.g. 'Add more FinSurv threshold edge cases' or 'Make TC-04 more specific'"}
                  disabled={isWaiting || submitting}
                  className="border-slate-200 pr-10 text-sm font-mono"
                />
              </div>
              <Button
                onClick={handleReply}
                disabled={!refinement.trim() || isWaiting || submitting}
                className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border-0 shadow-sm shrink-0"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <SendHorizonal className="w-4 h-4" />}
                {submitting ? "Sending…" : "Refine"}
              </Button>
              {/* APPROVE & CLOSE — shown once QE artefacts have been produced, retained across all subsequent refinement turns */}
              {hasEverSeenQEOutput && lastCompleted && !isWaiting && (
                <Button
                  onClick={openApprovalModal}
                  className="gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white border-0 shadow-sm shrink-0 font-semibold"
                >
                  <Lock className="w-4 h-4" />
                  APPROVE_AND_CLOSE
                </Button>
              )}
            </div>
            <p className="text-[10px] text-slate-400 pl-1">
              Refine scenarios until satisfied, then click <strong>APPROVE_AND_CLOSE</strong> to freeze and download final artifacts.
            </p>
          </>
        )}
      </div>

      {/* ── Approval Modal ─────────────────────────────────────────────── */}
      <Dialog
        open={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        title="Approve & Close Artifacts"
        description="Complete the fields below to formally approve and freeze this QE artifact set."
        className="max-w-lg"
      >
        <div className="space-y-5">
          {/* Approver name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Approver Name <span className="text-red-400">*</span>
            </label>
            <Input
              value={modalApproverName}
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setModalApproverName(e.target.value);
                if (modalErrors.name) setModalErrors(p => ({ ...p, name: undefined }));
              }}
              placeholder="e.g. Jane Smith — QA Lead"
              className="border-slate-200 text-sm"
            />
            {modalErrors.name && (
              <p className="text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {modalErrors.name}
              </p>
            )}
          </div>

          {/* Approval comments */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Approval Comments <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={modalComments}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setModalComments(e.target.value)}
              rows={4}
              placeholder="e.g. Reviewed by QA Lead — all FinSurv scenarios confirmed against SARB circular 6/2024. No further changes required."
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-800 placeholder:text-slate-400 resize-y focus:outline-none focus:ring-2 focus:ring-emerald-300"
            />
          </div>

          {/* Acknowledgment */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={modalAck}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setModalAck(e.target.checked);
                  if (modalErrors.ack) setModalErrors(p => ({ ...p, ack: undefined }));
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                I confirm that I have reviewed this artifact set and that the content is
                <strong> complete, accurate, and audit-ready</strong>. I understand that
                approving will freeze the content and that any post-closure changes require
                a formal reopen with reason.
              </span>
            </label>
            {modalErrors.ack && (
              <p className="text-xs text-red-600 flex items-center gap-1 mt-2 pl-7">
                <AlertCircle className="w-3 h-3" /> {modalErrors.ack}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowApprovalModal(false)}
              className="text-slate-600 border-slate-200"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmApproval}
              className="gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white border-0 font-semibold"
            >
              <ShieldCheck className="w-4 h-4" />
              Confirm Approval &amp; Close
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export function AgentRunForm() {
  const { hasProvider, isLoading: providersLoading } = useProviders();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>("input");
  const [prompt, setPrompt] = useState("");
  const [label, setLabel] = useState("");
  const [outputFormat, setOutputFormat] = useState<"standard" | "bdd">("standard");
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState("");
  const [activeRun, setActiveRun] = useState<AgentRun | null>(null);
  const [savedUserStory, setSavedUserStory] = useState<string | null>(null);

  const isTerminal = (status: string) =>
    status === "completed" || status === "failed" || status === "awaiting_approval";

  const pollStatus = useCallback(async () => {
    if (!activeRun || isTerminal(activeRun.status)) return;
    try {
      const s = await getRunStatus(activeRun.id);
      if (s.status !== activeRun.status) {
        if (s.status === "awaiting_approval") {
          const full = await getRun(activeRun.id);
          setActiveRun(full);
          setPhase("reviewing");
        } else if (s.status === "completed" || s.status === "failed") {
          const full = await getRun(activeRun.id);
          setActiveRun(full);
          setPhase("done");
        } else {
          setActiveRun((prev) => prev ? { ...prev, status: s.status } : prev);
        }
      }
    } catch {
      /* keep polling */
    }
  }, [activeRun]);

  useEffect(() => {
    if (!activeRun || isTerminal(activeRun.status)) return;
    const interval = setInterval(pollStatus, 1000);
    return () => clearInterval(interval);
  }, [activeRun, pollStatus]);

  async function handleExecute() {
    setError("");
    if (!prompt.trim()) {
      setError("Prompt is required.");
      return;
    }
    setExecuting(true);
    try {
      // Always use modular Step-1 path
      const run = await createStep1Run(prompt.trim(), label.trim() || undefined);
      setActiveRun(run);
      setPhase("running");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to start agent.");
    } finally {
      setExecuting(false);
    }
  }

  async function handleApprove(editedUserStory: string) {
    if (!activeRun) return;
    setSavedUserStory(editedUserStory);
    setPhase("approving");
    try {
      const step2Run = await approveRun(activeRun.id, editedUserStory, "Step 2 — Test Scenarios", outputFormat);
      setActiveRun(step2Run);
      setPhase("running");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to approve.");
      setPhase("reviewing");
    }
  }

  function handleNewRun() {
    setPhase("input");
    setActiveRun(null);
    setSavedUserStory(null);
    setError("");
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (phase === "running" && activeRun) {
    return (
      <ProgressCard
        run={activeRun}
        onViewReports={() => navigate("/reports")}
      />
    );
  }

  if ((phase === "reviewing" || phase === "approving") && activeRun) {
    return (
      <Step1ReviewCard
        key={activeRun.id}
        run={activeRun}
        submitting={phase === "approving"}
        onApprove={handleApprove}
        onNewRun={handleNewRun}
        onRefined={(newRun) => setActiveRun(newRun)}
      />
    );
  }

  if (phase === "done" && activeRun) {
    return (
      <ConversationThread
        rootRun={activeRun}
        savedUserStory={savedUserStory ?? activeRun.approvedUserStory}
        onNewRun={handleNewRun}
        onViewReports={() => navigate("/reports")}
      />
    );
  }

  // ── Input phase ─────────────────────────────────────────────────────────────
  return (
    <div className="w-full space-y-5">
      {/* Provider warning */}
      {!providersLoading && !hasProvider && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            No LLM provider configured.{" "}
            <button
              className="underline font-semibold hover:text-amber-900"
              onClick={() => navigate("/configuration")}
            >
              Configure one first
            </button>{" "}
            to enable agent features.
          </span>
        </div>
      )}

      {/* Input card */}
      <div className="rounded-2xl border border-indigo-100 shadow-sm overflow-hidden bg-gradient-to-br from-white via-white to-slate-50/80">
        {/* Gradient header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Payments Rail QE Agent</p>
              <p className="text-[11px] text-white/70">Describe a payment flow to generate User Stories, Acceptance Criteria and Test Scenarios</p>
            </div>
          </div>
          <button
            onClick={() => setPrompt("User initiates a R50,000 EFT transfer from Standard Bank (ZA) to a beneficiary in Namibia. Requires FinSurv reporting")}
            className="shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/30 transition-colors"
            title="Load sample payment flow"
          >
            Sample Input
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Label */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">
              Label
              <span className="text-slate-400 font-normal ml-1">(optional)</span>
            </Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="My agent run"
              className="border-slate-200"
            />
          </div>

          {/* Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="w-3 h-3 text-slate-400" />
              <Label className="text-xs font-semibold text-slate-600">
                User Input <span className="text-red-400">*</span>
              </Label>
            </div>
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the payment flow (e.g. A retail customer initiates an EFT credit of ZAR 45,000 in South Africa)…"
              className="border-slate-200 font-mono"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && hasProvider && !executing) {
                  handleExecute();
                }
              }}
            />
          </div>

          {/* Output format toggle */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">Test Scenario Format</Label>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 w-fit">
              <button
                type="button"
                onClick={() => setOutputFormat("standard")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  outputFormat === "standard"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => setOutputFormat("bdd")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  outputFormat === "bdd"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                BDD (Given / When / Then)
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              {outputFormat === "bdd"
                ? "Test scenarios will be written in Gherkin BDD format (Given / When / Then / And)"
                : "Test scenarios will use standard numbered format grouped by Functional, Boundary, Negative, Regulatory"}
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Execute button */}
          <div className="flex justify-end pt-1">
            <Button
              onClick={handleExecute}
              disabled={executing || (!hasProvider && !providersLoading)}
              size="lg"
              className="gap-2 px-8 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold shadow-sm border-0"
            >
              {executing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Starting…
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Generate US &amp; Scenarios
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
