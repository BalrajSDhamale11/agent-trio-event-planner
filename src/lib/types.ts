export type Deliverable = "schedule" | "budget" | "checklist";
export interface EventInput {
  eventType: string;
  date: string; /* YYYY-MM-DD */
  budget: number; /* INR, integer */
  guests: number;
}
export interface Ctx extends EventInput {
  today: string;
  daysUntilEvent: number;
} // computed in code, never by the LLM
export interface MastermindOut {
  assumptions: string[];
  steps: { id: Deliverable; instruction: string }[];
}
export interface ScheduleItem {
  start: string;
  end: string;
  activity: string;
  note?: string;
} // "HH:MM" 24h
export interface BudgetLine {
  category: string;
  amount: number;
  note: string;
} // percent is computed in the UI
export interface ChecklistItem {
  task: string;
  due: string; /* YYYY-MM-DD */
  priority: "high" | "medium" | "low";
  note?: string;
}
export interface Plan {
  schedule: ScheduleItem[];
  budget: BudgetLine[];
  checklist: ChecklistItem[];
}
export interface Issue {
  target: Deliverable;
  severity: "high" | "medium" | "low";
  problem: string;
  fix: string;
  source: "devil" | "code";
}
export interface DevilOut {
  verdict: "approve" | "revise";
  issues: Issue[];
  risks: string[];
}
export interface TraceEvent {
  agent: "mastermind" | "workhorse" | "devil" | "code";
  round: number;
  status: "running" | "done" | "sent_back";
  message: string;
}
