import {
  computeDaysUntilEvent,
  getTodayDateString,
  runCodeChecks,
} from "./checks";
import type {
  BudgetLine,
  ChecklistItem,
  Ctx,
  Deliverable,
  DevilOut,
  EventInput,
  Issue,
  MastermindOut,
  Plan,
  ScheduleItem,
  TraceEvent,
} from "./types";

interface WorkhorseResponse<T> {
  deliverable: Deliverable;
  items: T[];
}

export interface OrchestrationResult {
  ctx: Ctx;
  assumptions: string[];
  plan: Plan;
  unresolvedIssues: Issue[];
  residualRisks: string[];
  approved: boolean;
  roundsUsed: number;
}

export interface OrchestratorCallbacks {
  onTrace: (event: TraceEvent, slotKey: string) => void;
  onPartialUpdate?: (partial: {
    assumptions?: string[];
    plan?: Partial<Plan>;
  }) => void;
}

async function callAgent<T>(
  agent: "mastermind" | "workhorse" | "devil",
  ctx: Ctx,
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent, ctx, payload }),
    signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof data?.error === "string"
        ? data.error
        : `Agent "${agent}" request failed (${res.status}).`;
    throw new Error(errMsg);
  }
  return data as T;
}

function summarizeTargets(issues: Issue[]): string {
  const targets = Array.from(new Set((issues ?? []).map((i) => i.target)));
  return targets.join(", ");
}

function readWorkhorseItems(
  out: unknown,
  id: Deliverable
): (ScheduleItem | BudgetLine | ChecklistItem)[] {
  if (!out || typeof out !== "object") {
    throw new Error(`Workhorse response for "${id}" is not an object.`);
  }
  const record = out as { items?: unknown };
  if (!Array.isArray(record.items)) {
    throw new Error(
      `Workhorse response for "${id}" is missing the "items" array.`
    );
  }
  return record.items as (ScheduleItem | BudgetLine | ChecklistItem)[];
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Agent request failed.";
}

export async function runEventPlannerOrchestration(
  input: EventInput,
  callbacks: OrchestratorCallbacks,
  signal?: AbortSignal
): Promise<OrchestrationResult> {
  const today = getTodayDateString();
  const daysUntilEvent = computeDaysUntilEvent(today, input.date);
  const ctx: Ctx = {
    ...input,
    today,
    daysUntilEvent,
  };

  // Step 1: Mastermind (Round 0)
  callbacks.onTrace(
    {
      agent: "mastermind",
      round: 0,
      status: "running",
      message: "Defining assumptions and assigning deliverables...",
    },
    "mastermind-0"
  );

  let mastermindOut: MastermindOut;
  try {
    mastermindOut = await callAgent<MastermindOut>(
      "mastermind",
      ctx,
      {},
      signal
    );
    if (!mastermindOut || typeof mastermindOut !== "object") {
      throw new Error("Mastermind response is not an object.");
    }
    if (!Array.isArray(mastermindOut.assumptions)) {
      throw new Error('Mastermind response is missing the "assumptions" array.');
    }
    if (!Array.isArray(mastermindOut.steps)) {
      throw new Error('Mastermind response is missing the "steps" array.');
    }
  } catch (err) {
    callbacks.onTrace(
      {
        agent: "mastermind",
        round: 0,
        status: "sent_back",
        message: `Error: ${toErrorMessage(err)}`,
      },
      "mastermind-0"
    );
    throw err;
  }

  const assumptions = mastermindOut.assumptions ?? [];
  const steps = mastermindOut.steps ?? [];

  callbacks.onTrace(
    {
      agent: "mastermind",
      round: 0,
      status: "done",
      message: `Prepared ${assumptions.length} assumptions and ${steps.length} deliverable briefs.`,
    },
    "mastermind-0"
  );

  callbacks.onPartialUpdate?.({ assumptions });

  const stepById = new Map<Deliverable, string>();
  for (const s of steps) {
    stepById.set(s.id, s.instruction);
  }

  const getInstruction = (id: Deliverable): string =>
    stepById.get(id) ??
    `Produce the ${id} deliverable for ${ctx.eventType} (${ctx.guests} guests, INR ${ctx.budget}).`;

  // Step 2: Workhorse initial parallel run (Round 0)
  const deliverables: Deliverable[] = ["schedule", "budget", "checklist"];
  const partialPlan: Partial<Plan> = {};

  const workhorsePromises = deliverables.map(async (id) => {
    const slotKey = `workhorse-0-${id}`;
    callbacks.onTrace(
      {
        agent: "workhorse",
        round: 0,
        status: "running",
        message: `Drafting ${id}...`,
      },
      slotKey
    );

    let items: (ScheduleItem | BudgetLine | ChecklistItem)[];
    try {
      const out = await callAgent<
        WorkhorseResponse<ScheduleItem | BudgetLine | ChecklistItem>
      >(
        "workhorse",
        ctx,
        { step: { id, instruction: getInstruction(id) } },
        signal
      );
      items = readWorkhorseItems(out, id) ?? [];
    } catch (err) {
      callbacks.onTrace(
        {
          agent: "workhorse",
          round: 0,
          status: "sent_back",
          message: `Error: ${toErrorMessage(err)}`,
        },
        slotKey
      );
      throw err;
    }

    if (id === "schedule") {
      partialPlan.schedule = items as ScheduleItem[];
    } else if (id === "budget") {
      partialPlan.budget = items as BudgetLine[];
    } else {
      partialPlan.checklist = items as ChecklistItem[];
    }
    callbacks.onPartialUpdate?.({ plan: { ...partialPlan } });

    callbacks.onTrace(
      {
        agent: "workhorse",
        round: 0,
        status: "done",
        message: `Completed ${id} (${items.length} items).`,
      },
      slotKey
    );

    return { id, items };
  });

  await Promise.all(workhorsePromises);

  let plan: Plan = {
    schedule: partialPlan.schedule ?? [],
    budget: partialPlan.budget ?? [],
    checklist: partialPlan.checklist ?? [],
  };

  // Step 3: Up to 2 revision rounds
  let previousDevilIssues: Issue[] = [];
  let residualRisks: string[] = [];
  let unresolvedIssues: Issue[] = [];
  let approved = false;
  let roundsUsed = 0;

  for (let round = 1; round <= 2; round++) {
    roundsUsed = round;

    // 3a. Deterministic code checks
    const codeSlot = `code-${round}`;
    callbacks.onTrace(
      {
        agent: "code",
        round,
        status: "running",
        message: "Verifying budget sum, time slots, and due-date bounds...",
      },
      codeSlot
    );

    const codeIssues = runCodeChecks(plan, ctx) ?? [];
    callbacks.onTrace(
      {
        agent: "code",
        round,
        status: codeIssues.length === 0 ? "done" : "sent_back",
        message:
          codeIssues.length === 0
            ? "All deterministic checks passed."
            : `Flagged ${codeIssues.length} mechanical issue${codeIssues.length === 1 ? "" : "s"} (${summarizeTargets(codeIssues)}).`,
      },
      codeSlot
    );

    // 3b. Devil's Advocate audit
    const devilSlot = `devil-${round}`;
    callbacks.onTrace(
      {
        agent: "devil",
        round,
        status: "running",
        message: "Auditing feasibility, omissions, and budget realism...",
      },
      devilSlot
    );

    let devilOut: DevilOut;
    try {
      devilOut = await callAgent<DevilOut>(
        "devil",
        ctx,
        {
          plan,
          previousIssues: previousDevilIssues,
        },
        signal
      );
      if (!devilOut || typeof devilOut !== "object") {
        throw new Error("Devil's Advocate response is not an object.");
      }
      if (!Array.isArray(devilOut.issues)) {
        throw new Error('Devil\'s Advocate response is missing the "issues" array.');
      }
      if (!Array.isArray(devilOut.risks)) {
        throw new Error('Devil\'s Advocate response is missing the "risks" array.');
      }
    } catch (err) {
      callbacks.onTrace(
        {
          agent: "devil",
          round,
          status: "sent_back",
          message: `Error: ${toErrorMessage(err)}`,
        },
        devilSlot
      );
      throw err;
    }

    const devilIssues = devilOut.issues ?? [];
    const devilRisks = devilOut.risks ?? [];

    residualRisks = devilRisks;
    previousDevilIssues = devilIssues;

    const devilSentBack = devilOut.verdict === "revise";
    callbacks.onTrace(
      {
        agent: "devil",
        round,
        status: devilSentBack ? "sent_back" : "done",
        message: devilSentBack
          ? `Sent back ${devilIssues.length} issue${devilIssues.length === 1 ? "" : "s"} (${summarizeTargets(devilIssues)}).`
          : "Approved the plan.",
      },
      devilSlot
    );

    // Stop early when Devil approves and code checks pass
    if (!devilSentBack && codeIssues.length === 0) {
      approved = true;
      unresolvedIssues = devilIssues.filter((i) => i.severity === "low");
      break;
    }

    // Re-run Workhorse only for affected deliverables
    const allIssues = [...codeIssues, ...devilIssues];
    const affectedDeliverables = deliverables.filter((id) =>
      allIssues.some(
        (issue) =>
          issue.target === id &&
          (issue.source === "code" ||
            issue.severity === "high" ||
            issue.severity === "medium")
      )
    );

    // Fallback: if Devil said "revise" with only low issues or mismatched target, target all mentioned
    const targetsToFix: Deliverable[] =
      affectedDeliverables.length > 0
        ? affectedDeliverables
        : Array.from(new Set(allIssues.map((i) => i.target)));

    if (targetsToFix.length === 0) {
      approved = codeIssues.length === 0 && !devilSentBack;
      unresolvedIssues = allIssues;
      break;
    }

    await Promise.all(
      targetsToFix.map(async (id) => {
        const slotKey = `workhorse-${round}-${id}`;
        const critique = allIssues.filter((i) => i.target === id);

        callbacks.onTrace(
          {
            agent: "workhorse",
            round,
            status: "running",
            message: `Revising ${id} for ${critique.length} critique item${critique.length === 1 ? "" : "s"}...`,
          },
          slotKey
        );

        let items: (ScheduleItem | BudgetLine | ChecklistItem)[];
        try {
          const out = await callAgent<
            WorkhorseResponse<ScheduleItem | BudgetLine | ChecklistItem>
          >(
            "workhorse",
            ctx,
            {
              step: { id, instruction: getInstruction(id) },
              previous: { deliverable: id, items: plan[id] ?? [] },
              critique,
            },
            signal
          );
          items = readWorkhorseItems(out, id) ?? [];
        } catch (err) {
          callbacks.onTrace(
            {
              agent: "workhorse",
              round,
              status: "sent_back",
              message: `Error: ${toErrorMessage(err)}`,
            },
            slotKey
          );
          throw err;
        }

        if (id === "schedule") {
          plan = { ...plan, schedule: items as ScheduleItem[] };
        } else if (id === "budget") {
          plan = { ...plan, budget: items as BudgetLine[] };
        } else {
          plan = { ...plan, checklist: items as ChecklistItem[] };
        }
        callbacks.onPartialUpdate?.({ plan });

        callbacks.onTrace(
          {
            agent: "workhorse",
            round,
            status: "done",
            message: `Fixed by Workhorse (round ${round}) — ${id} (${items.length} items).`,
          },
          slotKey
        );
      })
    );

    // After round 2 fixes, run final deterministic code check to surface anything still unresolved
    if (round === 2) {
      const finalCodeSlot = "code-final";
      callbacks.onTrace(
        {
          agent: "code",
          round: 2,
          status: "running",
          message: "Running final verification checks after round 2 revisions...",
        },
        finalCodeSlot
      );
      const remainingCodeIssues = runCodeChecks(plan, ctx) ?? [];
      callbacks.onTrace(
        {
          agent: "code",
          round: 2,
          status: remainingCodeIssues.length === 0 ? "done" : "sent_back",
          message:
            remainingCodeIssues.length === 0
              ? "Final mechanical checks passed."
              : `${remainingCodeIssues.length} mechanical issue${remainingCodeIssues.length === 1 ? "" : "s"} remain unresolved.`,
        },
        finalCodeSlot
      );

      // Keep any remaining code issues plus any blocking Devil issues from round 2 that weren't re-audited
      const unverifiedDevilIssues = devilIssues
        .filter((i) => i.severity === "high" || i.severity === "medium")
        .map((i) => ({
          ...i,
          problem: `${i.problem} (Addressed in round 2; awaiting re-audit)`,
        }));
      unresolvedIssues = [...remainingCodeIssues, ...unverifiedDevilIssues];
    }
  }

  return {
    ctx,
    assumptions,
    plan,
    unresolvedIssues,
    residualRisks,
    approved,
    roundsUsed,
  };
}
