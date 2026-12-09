import type { Ctx, EventInput, Issue, Plan } from "./types";

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

export function computeDaysUntilEvent(today: string, eventDate: string): number {
  const [ty, tm, td] = today.split("-").map(Number);
  const [ey, em, ed] = eventDate.split("-").map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eUtc - tUtc) / 86_400_000);
}

export function addDaysToDateString(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function parseTimeToMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function validateEventInput(
  input: Partial<EventInput>,
  today: string
): { valid: true; data: EventInput } | { valid: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const eventType = typeof input.eventType === "string" ? input.eventType.trim() : "";
  if (!eventType) {
    errors.eventType = "Enter an event type.";
  } else if (eventType.length > 80) {
    errors.eventType = "Event type must be 80 characters or fewer.";
  }

  const date = typeof input.date === "string" ? input.date.trim() : "";
  if (!date || !isValidDateString(date)) {
    errors.date = "Enter a valid date (YYYY-MM-DD).";
  } else if (date < today) {
    errors.date = "Event date cannot be in the past.";
  }

  const budget = Number(input.budget);
  if (!Number.isFinite(budget) || !Number.isInteger(budget) || budget <= 0) {
    errors.budget = "Budget must be a positive whole number in INR.";
  }

  const guests = Number(input.guests);
  if (
    !Number.isFinite(guests) ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > 10000
  ) {
    errors.guests = "Guests must be a whole number between 1 and 10,000.";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      eventType,
      date,
      budget,
      guests,
    },
  };
}

export function runCodeChecks(plan: Plan, ctx: Ctx): Issue[] {
  const issues: Issue[] = [];

  // 1. Budget checks
  if (!Array.isArray(plan.budget) || plan.budget.length === 0) {
    issues.push({
      target: "budget",
      severity: "high",
      problem: "Budget contains no line items.",
      fix: `Add budget line items that sum to exactly INR ${ctx.budget}.`,
      source: "code",
    });
  } else {
    let sum = 0;
    let hasNegativeOrInvalid = false;

    for (const line of plan.budget) {
      if (
        typeof line.amount !== "number" ||
        !Number.isFinite(line.amount) ||
        line.amount < 0
      ) {
        hasNegativeOrInvalid = true;
        issues.push({
          target: "budget",
          severity: "high",
          problem: `Budget line "${line.category || "Unnamed"}" has an invalid or negative amount (${line.amount}).`,
          fix: "Use a non-negative integer INR amount for every budget line.",
          source: "code",
        });
      } else {
        if (!Number.isInteger(line.amount)) {
          issues.push({
            target: "budget",
            severity: "medium",
            problem: `Budget line "${line.category}" has a non-integer amount (${line.amount}).`,
            fix: "Round all budget line amounts to whole integer INR values.",
            source: "code",
          });
        }
        sum += line.amount;
      }
    }

    if (!hasNegativeOrInvalid && sum !== ctx.budget) {
      const diff = ctx.budget - sum;
      issues.push({
        target: "budget",
        severity: "high",
        problem: `Budget lines sum to INR ${sum}, which differs from the target budget of INR ${ctx.budget} by INR ${Math.abs(diff)}.`,
        fix: `Adjust line item amounts by ${diff > 0 ? `+${diff}` : diff} INR so the total equals exactly INR ${ctx.budget}.`,
        source: "code",
      });
    }
  }

  // 2. Schedule checks
  if (!Array.isArray(plan.schedule)) {
    issues.push({
      target: "schedule",
      severity: "high",
      problem: "Schedule is missing.",
      fix: "Provide 6 to 14 chronological schedule items in 24h HH:MM format.",
      source: "code",
    });
  } else {
    if (plan.schedule.length < 6 || plan.schedule.length > 14) {
      issues.push({
        target: "schedule",
        severity: "high",
        problem: `Schedule has ${plan.schedule.length} items, which is outside the required 6-14 item range.`,
        fix:
          plan.schedule.length < 6
            ? "Expand the schedule to at least 6 distinct chronological items (including setup and cleanup)."
            : "Consolidate the schedule to at most 14 items.",
        source: "code",
      });
    }

    const parsed: { index: number; startMin: number | null; endMin: number | null }[] = [];

    for (let i = 0; i < plan.schedule.length; i++) {
      const item = plan.schedule[i];
      const startMin = typeof item.start === "string" ? parseTimeToMinutes(item.start) : null;
      const endMin = typeof item.end === "string" ? parseTimeToMinutes(item.end) : null;

      if (startMin === null || endMin === null) {
        issues.push({
          target: "schedule",
          severity: "high",
          problem: `Schedule item "${item.activity}" has invalid 24-hour time format (${item.start} - ${item.end}).`,
          fix: 'Use valid 24-hour "HH:MM" times (00:00 to 23:59) for start and end.',
          source: "code",
        });
      } else if (startMin >= endMin) {
        issues.push({
          target: "schedule",
          severity: "high",
          problem: `Schedule item "${item.activity}" has start (${item.start}) not earlier than end (${item.end}).`,
          fix: `Ensure start time is strictly before end time for "${item.activity}".`,
          source: "code",
        });
      }

      parsed.push({ index: i, startMin, endMin });
    }

    for (let i = 1; i < parsed.length; i++) {
      const prev = parsed[i - 1];
      const curr = parsed[i];
      if (
        prev.startMin !== null &&
        prev.endMin !== null &&
        curr.startMin !== null &&
        curr.endMin !== null
      ) {
        const prevItem = plan.schedule[prev.index];
        const currItem = plan.schedule[curr.index];
        if (curr.startMin < prev.startMin) {
          issues.push({
            target: "schedule",
            severity: "high",
            problem: `Schedule is out of chronological order: "${currItem.activity}" (${currItem.start}) starts before "${prevItem.activity}" (${prevItem.start}).`,
            fix: "Sort all schedule items in chronological order with no overlaps.",
            source: "code",
          });
        } else if (curr.startMin < prev.endMin) {
          issues.push({
            target: "schedule",
            severity: "high",
            problem: `Schedule overlap: "${prevItem.activity}" (${prevItem.start}-${prevItem.end}) overlaps with "${currItem.activity}" (${currItem.start}-${currItem.end}).`,
            fix: `Adjust times so "${currItem.activity}" starts at or after ${prevItem.end}.`,
            source: "code",
          });
        }
      }
    }
  }

  // 3. Checklist checks
  if (!Array.isArray(plan.checklist)) {
    issues.push({
      target: "checklist",
      severity: "high",
      problem: "Checklist is missing.",
      fix: `Provide 8 to 15 tasks with due dates between ${ctx.today} and ${ctx.date}.`,
      source: "code",
    });
  } else {
    if (plan.checklist.length < 8 || plan.checklist.length > 15) {
      issues.push({
        target: "checklist",
        severity: "high",
        problem: `Checklist has ${plan.checklist.length} tasks, which is outside the required 8-15 task range.`,
        fix:
          plan.checklist.length < 8
            ? "Add more actionable tasks so the checklist has 8-15 items."
            : "Consolidate the checklist to at most 15 tasks.",
        source: "code",
      });
    }

    for (const item of plan.checklist) {
      if (typeof item.due !== "string" || !isValidDateString(item.due)) {
        issues.push({
          target: "checklist",
          severity: "high",
          problem: `Checklist task "${item.task}" has invalid due date "${item.due}".`,
          fix: `Set a valid YYYY-MM-DD due date between ${ctx.today} and ${ctx.date}.`,
          source: "code",
        });
      } else if (item.due < ctx.today || item.due > ctx.date) {
        issues.push({
          target: "checklist",
          severity: "high",
          problem: `Checklist task "${item.task}" has due date ${item.due}, outside ${ctx.today} to ${ctx.date}.`,
          fix: `Move the due date of "${item.task}" into the range ${ctx.today} to ${ctx.date}.`,
          source: "code",
        });
      }
    }
  }

  return issues;
}
