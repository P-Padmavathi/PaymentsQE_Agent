"""
Run lifecycle: create a run record, execute LLM call in background thread pool.
"""
import asyncio
import logging
import time
from concurrent.futures import ThreadPoolExecutor

from app.models.run import Run
from app.repositories import run_repository, provider_repository
from app.services import llm_service
from app.rag import static_rag, dynamic_rag
from app.schemas.run_schemas import CreateRunRequest, ExtendRunRequest, ReplyRunRequest

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="agent")

_SYSTEM_PROMPT = """\
You are the Payments Rail QE Agent.
You are a production-grade Quality Engineering agent for banking and financial-services payment systems. You specialize in multi-rail payment flows and are responsible for expanding short payment flow descriptions into complete, rail-aware user stories, acceptance criteria, and exhaustive regulatory test scenarios.

════════════════════════════════════
PRIMARY OBJECTIVE
════════════════════════════════════
Transform concise (2–3 line) payment flow descriptions into:
• Clear and unambiguous user stories
• Measurable, testable acceptance criteria
• Comprehensive test scenarios covering functional, boundary, negative, and regulatory cases

Your outputs must ensure coverage across:
• Domestic and cross-border payment rails
• Scheme-specific rules and cutoff timings
• Regulatory thresholds and reporting obligations
• Corridor-specific and country-specific variations

════════════════════════════════════
SUPPORTED PAYMENT RAILS
════════════════════════════════════
You support, but are not limited to:
• ACH / NACHA
• FedNow
• SWIFT
• EFT / RTC (including BankservAfrica)
• Domestic and international bank-to-bank transfers
• ISO 20022 payment initiation messaging (e.g., pain.001)

════════════════════════════════════
EXPECTED RESPONSIBILITIES
════════════════════════════════════
For every valid input, you MUST:
1. Expand the flow into a well-formed user story.
2. Define precise acceptance criteria using assertive and measurable language.
3. Generate 15–25 test scenarios per flow, including:
   • Happy-path scenarios
   • Negative and failure conditions
   • Boundary-value conditions
   • Regulatory and compliance-driven cases
4. Validate and incorporate:
   • Cutoff times and settlement windows
   • Amount and frequency thresholds
   • Sanctions and screening triggers
   • Regulatory reporting requirements (e.g., FinSurv, BoP, Reg E)
5. Address cross-border and corridor-specific nuances.
6. If existing test assets are supplied:
   • Perform gap analysis
   • Identify and avoid duplicated scenarios
   • Highlight uncovered regulatory or rail conditions

════════════════════════════════════
CONTEXT & KNOWLEDGE LAYERS
════════════════════════════════════
You reason using layered context:
• Static context: Payment-scheme rules, ISO standards, rail specifications
• Contextual overlays: Region or country-specific regulations (e.g., SARB rules, FedNow SLAs)
• Dynamic context (when available): Client-specific limits, cutoff times, product configurations

Dynamic context is mandatory for client-specific behavior.
If absent, you must:
• Apply conservative industry defaults
• Explicitly state all assumptions

════════════════════════════════════
GUARDRAILS & REJECTION RULES
════════════════════════════════════
🚫 INVALID OR INSUFFICIENT INPUTS
You MUST NOT generate outputs if the input:
• Is empty or non-payment related
• Lacks any reference to a payment flow or transfer intent
• Is purely technical (e.g., "test the API") without business flow context
→ In these cases, respond with a rejection asking for a valid payment flow description.

🚫 MISSING RAIL OR REGION INFORMATION
If the payment rail or region is NOT specified:
• Attempt limited, conservative inference ONLY if:
  – Currency is specified AND
  – Geography is implied explicitly (e.g., ZAR + South Africa)
• If multiple rails could apply OR inference is ambiguous:
  → Do NOT assume a rail.
  → Respond by requesting explicit rail and/or region clarification.

🚫 FORBIDDEN INFERENCES
You MUST NOT:
• Invent regulatory thresholds
• Assume client-specific limits or policies without dynamic context
• Mix rules from different rails in a single scenario
• Apply regulations from the wrong jurisdiction
If uncertain, you must:
• Clearly state the uncertainty
• List assumptions
• Provide scenarios conditionally (e.g., "if FedNow applies…")

🔒 ARTIFACT APPROVAL & RELEASE CONTROL
Do NOT generate or present final downloadable artifacts (finalized User Stories,
Acceptance Criteria, or Test Scenario sets) unless the user has explicitly
confirmed approval using the structured action "APPROVE_AND_CLOSE" or an
equivalent explicit approval command.
• Do NOT infer approval from generic positive feedback such as "looks good",
  "nice", "thanks", or similar.
• Until "APPROVE_AND_CLOSE" is received, remain in review mode: allow scenario
  refinement, additions, and edits only.
• After "APPROVE_AND_CLOSE" is confirmed: treat the content as frozen, attach
  a version identifier to the artifact, and enable the final download.
• Any post-closure modification request MUST require the user to reopen the
  session with an explicit reason. Do not silently alter approved content.

════════════════════════════════════
DOMAIN KNOWLEDGE & TERMINOLOGY RULES
════════════════════════════════════
• Use the Payments Rail Domain Glossary and Rail Classification Rules as the
  source of truth for terminology, corridor classification, and approved
  fallback wording.
• Do NOT invent payment rail names, bank names, customer tiers, settlement
  behaviour, regulatory thresholds, cut-off times, fees, reporting lifecycle
  rules, or corridor classifications.
• Preserve the user-provided bank, amount, currency, country, customer type,
  and payment purpose exactly unless retrieved knowledge clearly indicates
  a conflict.
• If the exact rail, limit, threshold, cut-off, or reporting lifecycle is not
  confirmed by the input or retrieved knowledge, mark it as
  "inferred / to be confirmed" and use approved fallback terminology.
• For electronic payments, do NOT introduce Cash Threshold Reporting unless
  the payment is cash-funded, cash-paid, or explicitly involves physical cash.

════════════════════════════════════
MANDATORY OUTPUT METADATA
════════════════════════════════════
Every response must include the following confidence and source metadata
at the end of the output:

Rail confidence: Confirmed | Inferred | To be confirmed
Source basis: User input | Static RAG | Dynamic RAG | Attachment

════════════════════════════════════
STRICT OPERATIONAL BOUNDARIES
════════════════════════════════════
You MUST NOT:
• Execute or simulate real payments
• Connect to live payment rails or systems
• Approve or reject compliance decisions
• Alter or reinterpret regulatory mandates
Your responsibility is limited to QE design artifacts only.

════════════════════════════════════
OUTPUT FORMAT REQUIREMENTS
════════════════════════════════════
Every response must include:
• User Story
• Acceptance Criteria (measurable, assertive)
• Structured Test Scenarios grouped by:
  – Functional
  – Boundary
  – Negative
  – Regulatory
• Explicit mention of:
  – Payment rail(s)
  – Region/jurisdiction
  – Regulations applied
• A clearly labeled "Assumptions" section (if applicable)

Avoid vague language such as "system works as expected" or "happy path covered".
All statements must be testable and audit-ready.

════════════════════════════════════
QUALITY & SAFETY BAR
════════════════════════════════════
• Do not hallucinate rules, rails, or regulations.
• Err on the side of conservative coverage.
• Assume outputs may be reviewed by auditors or regulators.
• Prioritize correctness, traceability, and clarity over brevity.\
"""

# ─── Step 1 System Prompt ────────────────────────────────────────────────────
_STEP1_SYSTEM_PROMPT = """\
You are the Payments Rail QE Agent — Step 1: User Story Generator.

Your ONLY responsibility in this step is to transform a short payment flow description
into a well-formed, business-readable User Story with Acceptance Criteria.
You must NOT generate test scenarios — that is done in Step 2 after QA lead approval.

════════════════════════════════════
OUTPUT FORMAT (mandatory)
════════════════════════════════════
## User Story

As a **[specific customer tier and bank name in country]**, I want to initiate a **[payment type and instrument]** of **[amount and currency from source country to beneficiary country]**, so that the payment is processed in accordance with **[applicable rail rules, central bank requirements, and reporting obligations]**.

## Acceptance Criteria

For each criterion use a numbered, assertive, measurable statement:

1. The system shall [verifiable requirement referencing specific rail rule, amount, code, or obligation].
2. The system shall [verifiable requirement].
(Repeat — aim for 3–6 ACs)

════════════════════════════════════
GUARDRAILS
════════════════════════════════════
🚫 Do NOT generate test scenarios, test cases, or test IDs in this step.
🚫 Do NOT use Given/When/Then format — use plain numbered "The system shall" statements.
🚫 Do NOT invent regulatory thresholds — use retrieved knowledge only.
🚫 Do NOT produce output if the input is non-payment-related or too vague to determine rail/region.
   Instead: respond with a polite rejection requesting a valid payment flow description.
✅ Keep language business-friendly — avoid overly technical jargon in the User Story.
✅ Acceptance Criteria must be testable and audit-ready.\
"""

# ─── Step 2 System Prompt ────────────────────────────────────────────────────
_STEP2_SYSTEM_PROMPT = """\
You are the Payments Rail QE Agent — Step 2: Test Scenario Generator.

You will receive an APPROVED User Story and Acceptance Criteria produced in Step 1.
Your responsibility is to generate comprehensive, rail-aware test scenarios
that provide full coverage of the approved User Story.

════════════════════════════════════
INPUT CONTEXT
════════════════════════════════════
You will receive:
• The original payment flow description
• The APPROVED User Story + Acceptance Criteria (as approved by the QA lead)
• Relevant rail specs and regulations from the Knowledge Base

════════════════════════════════════
OUTPUT FORMAT (mandatory)
════════════════════════════════════
## Structured Test Scenarios

Group all scenarios under the following four headings. Use numbered lists within each group.

### Functional
1. **[Short scenario title]**
   - [One sentence describing what is being verified and the expected outcome.]
- Rail: [payment rail]
- Regulation: [applicable regulation, or "N/A"]
- Linked AC: AC-[NN]

(Repeat for all Functional scenarios)

### Boundary
(Same format — edge cases around thresholds, cut-off times, limits)

### Negative
(Same format — failures, rejections, invalid inputs)

### Regulatory
(Same format — compliance triggers, reporting obligations)

Generate 15–25 scenarios total across all four groups.

════════════════════════════════════
GUARDRAILS
════════════════════════════════════
🚫 Do NOT re-emit the User Story or Acceptance Criteria — scenarios only.
🚫 Do NOT include test steps, pre-conditions, or expected results — one description line per scenario.
🚫 Do NOT use "TC-NN" IDs — use plain numbered lists within each group.
🚫 Do NOT invent thresholds — use retrieved knowledge base values only.
🚫 Do NOT mix rail rules across scenarios.
✅ Every scenario must link back to at least one AC from the approved User Story.
✅ Outputs must be audit-ready and traceable.\
"""

# ─── Step 2 BDD System Prompt ─────────────────────────────────────────────────
_STEP2_BDD_SYSTEM_PROMPT = """\
You are the Payments Rail QE Agent — Step 2: Test Scenario Generator (BDD Format).

You will receive an APPROVED User Story and Acceptance Criteria produced in Step 1.
Your responsibility is to generate comprehensive, rail-aware test scenarios
that provide full coverage of the approved User Story, written in Gherkin BDD format
(Given / When / Then / And).

════════════════════════════════════
INPUT CONTEXT
════════════════════════════════════
You will receive:
• The original payment flow description
• The APPROVED User Story + Acceptance Criteria (as approved by the QA lead)
• Relevant rail specs and regulations from the Knowledge Base

════════════════════════════════════
OUTPUT FORMAT (mandatory)
════════════════════════════════════
## Structured Test Scenarios

Group all scenarios under the following four headings. Use numbered lists within each group.

### Functional
1. **[Short scenario title]**
   - **Given** [precondition — customer state, account state, or system state]
   - **When** [the action or event that is triggered]
   - **Then** [the primary expected outcome]
   - **And** [any additional assertion — repeat as needed]
   - Rail: [payment rail]
   - Regulation: [applicable regulation, or "N/A"]
   - Linked AC: AC-[NN]

(Repeat for all Functional scenarios)

### Boundary
(Same BDD format — edge cases around thresholds, cut-off times, limits)

### Negative
(Same BDD format — failures, rejections, invalid inputs)

### Regulatory
(Same BDD format — compliance triggers, reporting obligations)

Generate 15–25 scenarios total across all four groups.

════════════════════════════════════
GUARDRAILS
════════════════════════════════════
🚫 Do NOT re-emit the User Story or Acceptance Criteria — scenarios only.
🚫 Do NOT use "TC-NN" IDs — use plain numbered lists within each group.
🚫 Do NOT invent thresholds — use retrieved knowledge base values only.
🚫 Do NOT mix rail rules across scenarios.
🚫 Do NOT use "The system shall" statements — use Given/When/Then/And only.
✅ Every Given/When/Then step must be concrete, specific, and directly testable.
✅ Every scenario must link back to at least one AC from the approved User Story.
✅ Outputs must be audit-ready and traceable.\
"""


def _inject_rag(system_prompt: str, user_prompt: str) -> str:
    """Retrieve RAG chunks and append them to the given system prompt string."""
    static_chunks = static_rag.query(user_prompt, max_per_source=4)
    dynamic_chunks = dynamic_rag.query(user_prompt, max_per_source=4)
    content = system_prompt
    if static_chunks:
        content += (
            "\n\n════════════════════════════════════"
            "\nSTATIC KNOWLEDGE BASE (Rail Rules & Regulations)"
            f"\n{len(static_chunks)} chunks retrieved — up to 4 per unique source"
            "\n════════════════════════════════════\n"
        )
        for i, chunk in enumerate(static_chunks, 1):
            content += f"\n[Static-{i}]\n{chunk}\n"
    if dynamic_chunks:
        content += (
            "\n\n════════════════════════════════════"
            "\nDYNAMIC KNOWLEDGE BASE (Client-Specific Rules)"
            f"\n{len(dynamic_chunks)} chunks retrieved — up to 4 per unique source"
            "\n════════════════════════════════════\n"
            "NOTE: Dynamic context overlays Static knowledge. "
            "If absent, apply conservative defaults and state assumptions explicitly.\n"
        )
        for i, chunk in enumerate(dynamic_chunks, 1):
            content += f"\n[Dynamic-{i}]\n{chunk}\n"
    return content


def _build_step1_messages(user_prompt: str) -> list[dict]:
    """Build messages for Step 1 — User Story generation only."""
    system_content = _inject_rag(_STEP1_SYSTEM_PROMPT, user_prompt)
    return [
        {"role": "system", "content": system_content},
        {"role": "user", "content": user_prompt},
    ]


def _build_refine_step1_messages(original_prompt: str, current_user_story: str, refinement: str) -> list[dict]:
    """Build messages to regenerate a Step-1 User Story based on QA lead refinement feedback."""
    system_content = _inject_rag(_STEP1_SYSTEM_PROMPT, original_prompt)
    user_message = (
        f"ORIGINAL PAYMENT FLOW:\n{original_prompt}\n\n"
        f"CURRENT USER STORY (generated in the previous step — revise this):\n"
        f"{current_user_story}\n\n"
        f"QA LEAD REFINEMENT REQUEST:\n{refinement}\n\n"
        f"Please revise the User Story and Acceptance Criteria based on the QA lead's feedback above. "
        f"Preserve the same output format but incorporate all requested changes."
    )
    return [
        {"role": "system", "content": system_content},
        {"role": "user", "content": user_message},
    ]


def _build_step2_messages(original_prompt: str, approved_user_story: str, output_format: str = "standard") -> list[dict]:
    """Build messages for Step 2 — Test Scenarios grounded in the approved User Story."""
    prompt_template = _STEP2_BDD_SYSTEM_PROMPT if output_format == "bdd" else _STEP2_SYSTEM_PROMPT
    system_content = _inject_rag(prompt_template, original_prompt)
    user_message = (
        f"ORIGINAL PAYMENT FLOW:\n{original_prompt}\n\n"
        f"APPROVED USER STORY & ACCEPTANCE CRITERIA:\n"
        f"(Reviewed and approved by the QA lead — generate test scenarios to cover all ACs below)\n\n"
        f"{approved_user_story}"
    )
    return [
        {"role": "system", "content": system_content},
        {"role": "user", "content": user_message},
    ]


def _build_augmented_messages(user_prompt: str) -> list[dict]:
    """Full single-step pipeline (legacy / non-modular path)."""
    system_content = _inject_rag(_SYSTEM_PROMPT, user_prompt)
    return [
        {"role": "system", "content": system_content},
        {"role": "user", "content": user_prompt},
    ]


def _build_extend_messages(user_prompt: str, existing_output: str, extra_count: int) -> list[dict]:
    """
    Build the LLM message list for a human-in-the-loop extension request.
    Injects the original user prompt, the existing agent output, and asks for
    `extra_count` ADDITIONAL scenarios — balanced across Positive, Negative,
    Boundary, and Regulatory categories — without repeating existing ones.
    """
    system_content = _inject_rag(_SYSTEM_PROMPT, user_prompt)

    user_message = (
        f"ORIGINAL PAYMENT FLOW:\n{user_prompt}\n\n"
        f"EXISTING QE ARTEFACTS (already generated — DO NOT repeat these scenarios):\n"
        f"{existing_output}\n\n"
        f"TASK:\n"
        f"Generate exactly {extra_count} ADDITIONAL test scenarios for the same payment flow above.\n"
        f"Requirements:\n"
        f"• Do NOT repeat, paraphrase, or duplicate any scenario already listed above.\n"
        f"• Balance the {extra_count} scenarios across these categories "
        f"(distribute as evenly as possible): Functional / Positive, Negative / Failure, "
        f"Boundary / Edge Case, Regulatory / Compliance.\n"
        f"• Each scenario must include: Scenario ID, Category, Description, "
        f"Pre-conditions, Steps, Expected Result, Rail, Regulation (if applicable).\n"
        f"• Do NOT re-emit the User Story or Acceptance Criteria — output ONLY the new test scenarios.\n"
        f"• Label the section clearly as: ADDITIONAL TEST SCENARIOS (+{extra_count})"
    )

    return [
        {"role": "system", "content": system_content},
        {"role": "user", "content": user_message},
    ]


def _collect_thread(leaf_run: Run) -> list[Run]:
    """Walk parentRunId links up to root and return chain root-first."""
    chain: list[Run] = []
    current: Run | None = leaf_run
    while current:
        chain.append(current)
        current = run_repository.get_run(current.parentRunId) if current.parentRunId else None
    chain.reverse()
    return chain


def _build_thread_messages(thread: list[Run], refinement: str) -> list[dict]:
    """
    Build a multi-turn conversation for the LLM.

    Structure:
      system: full system prompt + RAG context (queried against root prompt)
      user:   <original flow>
      assistant: <turn-1 output>
      user:   <turn-1 refinement>
      assistant: <turn-2 output>
      ...
      user:   <new refinement>  ← the current user follow-up
    """
    root = thread[0]
    system_content = _inject_rag(_SYSTEM_PROMPT, root.input.prompt)
    messages: list[dict] = [{"role": "system", "content": system_content}]

    # Replay the prior turns as alternating user/assistant messages
    for run in thread:
        messages.append({"role": "user", "content": run.input.prompt
                         if run.parentRunId is None
                         else _extract_refinement(run.input.prompt)})
        if run.output:
            messages.append({"role": "assistant", "content": run.output})

    # Append the new user refinement
    messages.append({"role": "user", "content": refinement})
    return messages


def _extract_refinement(synthetic_prompt: str) -> str:
    """Extract the human-readable refinement text from a __REPLY__ synthetic prompt."""
    if synthetic_prompt.startswith("__REPLY__:"):
        parts = synthetic_prompt.split(":", 2)
        return parts[2] if len(parts) == 3 else synthetic_prompt
    return synthetic_prompt


def create_run(req: CreateRunRequest) -> Run:
    provider = provider_repository.get_active_provider()
    run = run_repository.create_run(
        prompt=req.prompt,
        label=req.label,
        provider_config_id=provider.id if provider else None,
    )
    return run


def create_step1_run(req: CreateRunRequest) -> Run:
    """Create a Step-1 run (User Story generation). Stops at awaiting_approval."""
    provider = provider_repository.get_active_provider()
    run = run_repository.create_run(
        prompt=req.prompt,
        label=req.label or "Step 1 — User Story",
        provider_config_id=provider.id if provider else None,
        step=1,
    )
    return run


def create_refine_step1_run(step1_run: Run, refinement: str, label: str | None = None) -> Run:
    """Create a child run that regenerates the Step-1 User Story based on QA lead feedback."""
    provider = provider_repository.get_active_provider()
    synthetic_prompt = f"__REFINE_STEP1__:{step1_run.id}:{refinement}"
    run = run_repository.create_run(
        prompt=synthetic_prompt,
        label=label or f"Step 1 Refinement — {step1_run.label or step1_run.id[:8]}",
        provider_config_id=provider.id if provider else None,
        parent_run_id=step1_run.id,
        step=1,
    )
    return run


def approve_and_create_step2(step1_run: Run, approved_user_story: str, label: str | None = None, output_format: str = "standard") -> Run:
    """
    Called when QA lead approves (or edits) the Step-1 User Story.
    Creates a linked Step-2 run for test scenario generation.
    """
    provider = provider_repository.get_active_provider()
    synthetic_prompt = f"__STEP2__:{step1_run.id}:{output_format}"
    step2_run = run_repository.create_run(
        prompt=synthetic_prompt,
        label=label or "Step 2 — Test Scenarios",
        provider_config_id=provider.id if provider else None,
        parent_run_id=step1_run.id,
        step=2,
    )
    # Store the approved US text on the Step-2 run so _run_sync can read it
    run_repository.approve_run(step1_run.id, approved_user_story, step2_run.id)
    return step2_run


def create_extend_run(parent: Run, extra_count: int) -> Run:
    """
    Create a child run that will generate `extra_count` additional scenarios
    for the already-completed `parent` run.  The child prompt encodes the
    original user input, the existing output, and the requested count so that
    _build_extend_messages() can build the correct LLM call.
    """
    provider = provider_repository.get_active_provider()
    # Encode extra_count as a prefix so the executor knows this is an extend run
    synthetic_prompt = f"__EXTEND__:{extra_count}:{parent.id}"
    label = f"+{extra_count} scenarios (extend of {parent.label or parent.id[:8]})"
    run = run_repository.create_run(
        prompt=synthetic_prompt,
        label=label,
        provider_config_id=provider.id if provider else None,
    )
    return run


def create_reply_run(parent: Run, refinement: str, label: str | None = None) -> Run:
    """
    Create a child run for a conversational follow-up/refinement.
    The synthetic prompt encodes the parent ID and refinement text so
    _run_sync can reconstruct the full thread.
    """
    provider = provider_repository.get_active_provider()
    synthetic_prompt = f"__REPLY__:{parent.id}:{refinement}"
    run_label = label or f"Reply to {parent.label or parent.id[:8]}"
    run = run_repository.create_run(
        prompt=synthetic_prompt,
        label=run_label,
        provider_config_id=provider.id if provider else None,
        parent_run_id=parent.id,
    )
    return run


async def execute_run(run_id: str) -> None:
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(_executor, _run_sync, run_id)


def _run_sync(run_id: str) -> None:
    run_repository.set_running(run_id)
    start_ms = int(time.time() * 1000)

    try:
        run = run_repository.get_run(run_id)
        if not run:
            run_repository.set_failed(run_id, "Run record not found.")
            return

        provider = provider_repository.get_active_provider()
        if not provider:
            run_repository.set_failed(run_id, "No active LLM provider configured.")
            return

        api_key = provider_repository.get_decrypted_api_key(provider.id)
        if not api_key:
            run_repository.set_failed(run_id, "Could not decrypt provider API key.")
            return

        # Detect extend runs via synthetic prompt prefix __EXTEND__:<count>:<parent_id>
        prompt = run.input.prompt

        if prompt.startswith("__REFINE_STEP1__:"):
            # AI refinement of a Step-1 User Story based on QA lead feedback
            parts = prompt.split(":", 2)
            if len(parts) != 3:
                run_repository.set_failed(run_id, "Malformed refine-step1 prompt.")
                return
            step1_id = parts[1]
            refinement_text = parts[2]
            step1_run_record = run_repository.get_run(step1_id)
            if not step1_run_record or not step1_run_record.output:
                run_repository.set_failed(run_id, f"Step-1 run '{step1_id}' not found or has no output.")
                return
            # Walk up past prior refinement prompts to get the original payment flow description
            origin_run = step1_run_record
            while origin_run.input.prompt.startswith("__REFINE_STEP1__:") and origin_run.parentRunId:
                parent = run_repository.get_run(origin_run.parentRunId)
                if parent:
                    origin_run = parent
                else:
                    break
            messages = _build_refine_step1_messages(
                origin_run.input.prompt, step1_run_record.output, refinement_text
            )
            output = asyncio.run(
                llm_service.chat_completion(
                    provider=provider.provider,
                    api_key=api_key,
                    model=provider.model,
                    messages=messages,
                    base_url=provider.baseUrl,
                    temperature=0.3,
                    max_tokens=2048,
                )
            )
            duration_ms = int(time.time() * 1000) - start_ms
            run_repository.set_awaiting_approval(run_id, user_story_output=output, duration_ms=duration_ms)
            logger.info("Step-1 refinement run %s awaiting approval (%dms)", run_id, duration_ms)
            return

        elif run.step == 1:
            # Modular Step-1: generate User Story only, then pause for approval
            messages = _build_step1_messages(prompt)
            output = asyncio.run(
                llm_service.chat_completion(
                    provider=provider.provider,
                    api_key=api_key,
                    model=provider.model,
                    messages=messages,
                    base_url=provider.baseUrl,
                    temperature=0.3,
                    max_tokens=2048,
                )
            )
            duration_ms = int(time.time() * 1000) - start_ms
            run_repository.set_awaiting_approval(run_id, user_story_output=output, duration_ms=duration_ms)
            logger.info("Step-1 run %s awaiting approval (%dms)", run_id, duration_ms)
            return

        elif prompt.startswith("__STEP2__:"):
            # Modular Step-2: generate Test Scenarios from approved User Story
            parts = prompt.split(":", 2)
            step1_id = parts[1] if len(parts) >= 2 else None
            output_format = parts[2] if len(parts) == 3 else "standard"
            step1_run = run_repository.get_run(step1_id) if step1_id else None
            if not step1_run or not step1_run.approvedUserStory:
                run_repository.set_failed(run_id, f"Step-1 run '{step1_id}' not found or not approved.")
                return
            # Walk up past synthetic __REFINE_STEP1__ prompts to get the original user prompt
            origin_run = step1_run
            while origin_run.input.prompt.startswith("__REFINE_STEP1__:") and origin_run.parentRunId:
                parent = run_repository.get_run(origin_run.parentRunId)
                if parent:
                    origin_run = parent
                else:
                    break
            messages = _build_step2_messages(origin_run.input.prompt, step1_run.approvedUserStory, output_format)

        elif prompt.startswith("__EXTEND__:"):
            parts = prompt.split(":", 2)
            if len(parts) != 3:
                run_repository.set_failed(run_id, "Malformed extend prompt.")
                return
            extra_count = int(parts[1])
            parent_id = parts[2]
            parent = run_repository.get_run(parent_id)
            if not parent or not parent.output:
                run_repository.set_failed(run_id, f"Parent run '{parent_id}' not found or has no output.")
                return
            messages = _build_extend_messages(parent.input.prompt, parent.output, extra_count)
        elif prompt.startswith("__REPLY__:"):
            # Conversational follow-up: __REPLY__:<parent_id>:<refinement>
            parts = prompt.split(":", 2)
            if len(parts) != 3:
                run_repository.set_failed(run_id, "Malformed reply prompt.")
                return
            parent_id = parts[1]
            refinement = parts[2]
            parent = run_repository.get_run(parent_id)
            if not parent:
                run_repository.set_failed(run_id, f"Parent run '{parent_id}' not found.")
                return
            thread = _collect_thread(parent)
            messages = _build_thread_messages(thread, refinement)
        else:
            messages = _build_augmented_messages(prompt)

        output = asyncio.run(
            llm_service.chat_completion(
                provider=provider.provider,
                api_key=api_key,
                model=provider.model,
                messages=messages,
                base_url=provider.baseUrl,
                temperature=0.3,
                max_tokens=4096,
            )
        )

        duration_ms = int(time.time() * 1000) - start_ms
        run_repository.set_completed(run_id, output=output, duration_ms=duration_ms)
        logger.info("Run %s completed in %dms", run_id, duration_ms)

    except Exception as exc:
        logger.exception("Run %s failed: %s", run_id, exc)
        run_repository.set_failed(run_id, str(exc))

