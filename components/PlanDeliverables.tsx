"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { Ctx, Deliverable, Issue, Plan } from "@/src/lib/types";

interface PlanDeliverablesProps {
  ctx: Ctx | null;
  assumptions: string[];
  plan: Partial<Plan> | null;
  unresolvedIssues: Issue[];
  residualRisks: string[];
  isRunning: boolean;
  error: string | null;
  onRetry: () => void;
  activeTab: Deliverable;
  onTabChange: (tab: Deliverable) => void;
}

function formatInr(amount: number): string {
  return `INR ${amount.toLocaleString("en-IN")}`;
}

const PRIORITY_STYLE: Record<
  "high" | "medium" | "low",
  { label: string; color: string }
> = {
  high: { label: "High", color: "#FF5C5C" },
  medium: { label: "Medium", color: "#FFB547" },
  low: { label: "Low", color: "#5BE49B" },
};

export default function PlanDeliverables({
  ctx,
  assumptions,
  plan,
  unresolvedIssues,
  residualRisks,
  isRunning,
  error,
  onRetry,
  activeTab,
  onTabChange,
}: PlanDeliverablesProps) {
  const [checklistFilter, setChecklistFilter] = useState<
    "all" | "high" | "medium" | "low"
  >("all");

  const hasPlan =
    plan &&
    ((plan.schedule && plan.schedule.length > 0) ||
      (plan.budget && plan.budget.length > 0) ||
      (plan.checklist && plan.checklist.length > 0));

  const filteredChecklist = plan?.checklist
    ? plan.checklist.filter(
        (item) =>
          checklistFilter === "all" || item.priority === checklistFilter
      )
    : [];

  // Group checklist items by due date
  const groupedChecklist = filteredChecklist.reduce(
    (acc, item) => {
      const dateKey = item.due;
      if (!acc[dateKey]) {
        acc[dateKey] = [];
      }
      acc[dateKey].push(item);
      return acc;
    },
    {} as Record<string, typeof filteredChecklist>
  );

  const sortedDates = Object.keys(groupedChecklist).sort((a, b) =>
    a.localeCompare(b)
  );

  const budgetTotal = plan?.budget
    ? plan.budget.reduce((acc, line) => acc + line.amount, 0)
    : 0;

  const targetBudget = ctx?.budget ?? budgetTotal;

  // Arrow key navigation handler for tablist
  function handleTabKeyDown(e: React.KeyboardEvent, current: Deliverable) {
    const tabs: Deliverable[] = ["schedule", "budget", "checklist"];
    const idx = tabs.indexOf(current);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = tabs[(idx + 1) % tabs.length];
      onTabChange(next);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
      onTabChange(prev);
    }
  }

  return (
    <div className="space-y-6">
      {/* Error banner with Retry */}
      {error && (
        <div
          role="alert"
          className="rounded-[16px] bg-[#131A2E] border border-[#FF5C5C]/50 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-[#FF5C5C] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-[#E8ECF8]">
                Planning run interrupted
              </h3>
              <p className="text-sm text-[#8A94B2] mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            disabled={isRunning}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5C5C]/15 hover:bg-[#FF5C5C]/25 border border-[#FF5C5C]/40 text-xs font-semibold text-[#E8ECF8] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5C5C]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* Empty State before first run */}
      {!hasPlan && !isRunning && !error && (
        <section
          aria-label="Empty state"
          className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-8 sm:p-12 text-center"
        >
          <div className="max-w-sm mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#8B7CFF]/15 text-[#8B7CFF] flex items-center justify-center mx-auto mb-2">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-[#E8ECF8]">
              Enter your event details and generate a plan
            </h3>
            <p className="text-sm text-[#8A94B2]">
              Choose an event type, date, budget, and guest count on the left or try the example preset to let Mastermind, Workhorse, and Devil&apos;s Advocate build your schedule, budget, and checklist.
            </p>
          </div>
        </section>
      )}

      {/* Mastermind Assumptions */}
      {assumptions.length > 0 && (
        <section
          aria-labelledby="assumptions-heading"
          className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2
              id="assumptions-heading"
              className="text-base font-semibold text-[#E8ECF8]"
            >
              Mastermind Assumptions
            </h2>
            {ctx && (
              <span className="text-xs text-[#8A94B2] tabular-nums">
                {ctx.eventType} · {ctx.guests} guests · {formatInr(ctx.budget)}
              </span>
            )}
          </div>
          <ul className="space-y-1.5 text-sm text-[#8A94B2] list-disc list-inside">
            {assumptions.map((item, idx) => (
              <li key={idx} className="text-[#E8ECF8]/90">
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Loading skeleton before first deliverable arrives */}
      {isRunning && !hasPlan && (
        <section
          aria-label="Loading deliverables"
          className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6 space-y-4"
        >
          <div className="h-9 w-64 bg-[#243049]/50 rounded-lg animate-pulse" />
          <div className="space-y-3 pt-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-12 bg-[#243049]/35 rounded-lg animate-pulse"
              />
            ))}
          </div>
        </section>
      )}

      {/* Deliverables Tabs */}
      {hasPlan && (
        <section
          aria-label="Event plan deliverables"
          className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6"
        >
          <div
            role="tablist"
            aria-label="Plan sections"
            className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-[#0B1020] border border-[#243049] w-fit mb-5"
          >
            <button
              type="button"
              role="tab"
              id="tab-schedule"
              aria-selected={activeTab === "schedule"}
              aria-controls="panel-schedule"
              tabIndex={activeTab === "schedule" ? 0 : -1}
              onClick={() => onTabChange("schedule")}
              onKeyDown={(e) => handleTabKeyDown(e, "schedule")}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
                activeTab === "schedule"
                  ? "bg-[#131A2E] text-[#E8ECF8] border border-[#243049]"
                  : "text-[#8A94B2] hover:text-[#E8ECF8]"
              }`}
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Schedule
              {plan?.schedule && (
                <span className="text-[#8A94B2] tabular-nums">
                  ({plan.schedule.length})
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              id="tab-budget"
              aria-selected={activeTab === "budget"}
              aria-controls="panel-budget"
              tabIndex={activeTab === "budget" ? 0 : -1}
              onClick={() => onTabChange("budget")}
              onKeyDown={(e) => handleTabKeyDown(e, "budget")}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
                activeTab === "budget"
                  ? "bg-[#131A2E] text-[#E8ECF8] border border-[#243049]"
                  : "text-[#8A94B2] hover:text-[#E8ECF8]"
              }`}
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              Budget
              {plan?.budget && (
                <span className="text-[#8A94B2] tabular-nums">
                  ({plan.budget.length})
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              id="tab-checklist"
              aria-selected={activeTab === "checklist"}
              aria-controls="panel-checklist"
              tabIndex={activeTab === "checklist" ? 0 : -1}
              onClick={() => onTabChange("checklist")}
              onKeyDown={(e) => handleTabKeyDown(e, "checklist")}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
                activeTab === "checklist"
                  ? "bg-[#131A2E] text-[#E8ECF8] border border-[#243049]"
                  : "text-[#8A94B2] hover:text-[#E8ECF8]"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              Checklist
              {plan?.checklist && (
                <span className="text-[#8A94B2] tabular-nums">
                  ({plan.checklist.length})
                </span>
              )}
            </button>
          </div>

          {/* Schedule Tab — Vertical Timeline */}
          {activeTab === "schedule" && (
            <div
              role="tabpanel"
              id="panel-schedule"
              aria-labelledby="tab-schedule"
            >
              {!plan?.schedule || plan.schedule.length === 0 ? (
                <p className="text-sm text-[#8A94B2] py-4">
                  Drafting schedule...
                </p>
              ) : (
                <div className="relative pl-6 sm:pl-8 border-l border-[#243049] ml-2 sm:ml-4 space-y-6 pt-2">
                  {plan.schedule.map((item, idx) => (
                    <div key={`${item.start}-${idx}`} className="relative group">
                      {/* Timeline dot */}
                      <div className="absolute -left-[31px] sm:-left-[39px] top-1 w-3.5 h-3.5 rounded-full bg-[#0B1020] border-2 border-[#2DD4BF] group-hover:scale-110 transition-transform" />

                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 mb-1">
                        <span className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
                          {item.start} – {item.end}
                        </span>
                      </div>
                      <div className="bg-[#0B1020] border border-[#243049] rounded-xl p-3.5">
                        <p className="text-sm font-semibold text-[#E8ECF8]">
                          {item.activity}
                        </p>
                        {item.note && (
                          <p className="text-xs text-[#8A94B2] mt-1 leading-relaxed">
                            {item.note}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Budget Tab */}
          {activeTab === "budget" && (
            <div
              role="tabpanel"
              id="panel-budget"
              aria-labelledby="tab-budget"
            >
              {!plan?.budget || plan.budget.length === 0 ? (
                <p className="text-sm text-[#8A94B2] py-4">
                  Drafting budget breakdown...
                </p>
              ) : (
                <div>
                  <div className="divide-y divide-[#243049] border-t border-[#243049]">
                    {plan.budget.map((line, idx) => {
                      const pct =
                        targetBudget > 0
                          ? Math.max(0, (line.amount / targetBudget) * 100)
                          : 0;
                      const barWidth = Math.min(100, pct);

                      return (
                        <div key={`${line.category}-${idx}`} className="py-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-[#E8ECF8]">
                              {line.category}
                            </span>
                            <div className="flex items-baseline gap-3 tabular-nums">
                              <span className="text-xs text-[#8A94B2]">
                                {pct.toFixed(1)}%
                              </span>
                              <span className="text-sm font-semibold text-[#E8ECF8]">
                                {formatInr(line.amount)}
                              </span>
                            </div>
                          </div>

                          <div
                            className="mt-2 h-1.5 w-full rounded-full bg-[#0B1020] overflow-hidden"
                            aria-hidden="true"
                          >
                            <div
                              className="h-full rounded-full bg-[#2DD4BF]"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>

                          <p className="text-xs text-[#8A94B2] mt-2 leading-relaxed">
                            {line.note}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 pt-3.5 border-t border-[#243049] flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-[#E8ECF8]">
                      Total allocated
                    </span>
                    <div className="flex items-baseline gap-3 tabular-nums">
                      {ctx && budgetTotal === ctx.budget ? (
                        <span className="text-xs text-[#5BE49B]">
                          Matches target (100.0%)
                        </span>
                      ) : ctx ? (
                        <span className="text-xs text-[#FF5C5C]">
                          Target {formatInr(ctx.budget)}
                        </span>
                      ) : null}
                      <span className="font-semibold text-[#E8ECF8]">
                        {formatInr(budgetTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Checklist Tab — Filter chips + Grouped by Due Date */}
          {activeTab === "checklist" && (
            <div
              role="tabpanel"
              id="panel-checklist"
              aria-labelledby="tab-checklist"
            >
              {/* Filter chips */}
              <div
                role="group"
                aria-label="Checklist priority filters"
                className="flex flex-wrap items-center gap-2 mb-4 pb-3 border-b border-[#243049]"
              >
                <span className="text-xs text-[#8A94B2] mr-1">Filter priority:</span>
                {(["all", "high", "medium", "low"] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setChecklistFilter(filter)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
                      checklistFilter === filter
                        ? "bg-[#8B7CFF] text-[#0B1020]"
                        : "bg-[#0B1020] text-[#8A94B2] border border-[#243049] hover:text-[#E8ECF8]"
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>

              {sortedDates.length === 0 ? (
                <p className="text-sm text-[#8A94B2] py-4">
                  No matching checklist items for this filter.
                </p>
              ) : (
                <div className="space-y-6">
                  {sortedDates.map((dateStr) => {
                    const items = groupedChecklist[dateStr];
                    return (
                      <div key={dateStr} className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-[#8B7CFF] bg-[#8B7CFF]/10 px-2.5 py-1 rounded-md tabular-nums">
                            Due {dateStr}
                          </span>
                          <span className="text-xs text-[#8A94B2] tabular-nums">
                            ({items.length} task{items.length === 1 ? "" : "s"})
                          </span>
                        </div>

                        <div className="divide-y divide-[#243049] border-t border-[#243049] bg-[#0B1020] rounded-xl px-4 border border-[#243049]">
                          {items.map((item, idx) => {
                            const p =
                              PRIORITY_STYLE[item.priority] ??
                              PRIORITY_STYLE.medium;
                            return (
                              <div
                                key={`${item.task}-${idx}`}
                                className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-[#E8ECF8]">
                                    {item.task}
                                  </p>
                                  {item.note && (
                                    <p className="text-xs text-[#8A94B2] mt-0.5 leading-relaxed">
                                      {item.note}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2.5 text-xs whitespace-nowrap shrink-0 tabular-nums">
                                  <span
                                    className="font-semibold"
                                    style={{ color: p.color }}
                                  >
                                    {p.label} priority
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Known Risks (Unresolved Issues + Devil's Residual Risks) */}
      {(unresolvedIssues.length > 0 || residualRisks.length > 0) && (
        <section
          aria-labelledby="known-risks-heading"
          className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 mb-3">
            <ShieldAlert
              className="w-4 h-4 text-[#FFB547] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="known-risks-heading"
              className="text-base font-semibold text-[#E8ECF8]"
            >
              Known risks
            </h2>
          </div>

          {unresolvedIssues.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-semibold text-[#FF5C5C] mb-2">
                Unresolved review items ({unresolvedIssues.length})
              </p>
              <ul className="divide-y divide-[#243049] border-t border-[#243049]">
                {unresolvedIssues.map((issue, idx) => (
                  <li key={idx} className="py-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A94B2] mb-1">
                      <span className="font-semibold text-[#E8ECF8] capitalize">
                        {issue.target}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className="font-medium capitalize"
                        style={{
                          color:
                            issue.severity === "high"
                              ? "#FF5C5C"
                              : issue.severity === "medium"
                                ? "#FFB547"
                                : "#8A94B2",
                        }}
                      >
                        {issue.severity} severity
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {issue.source === "code" ? "Code check" : "Devil's Advocate"}
                      </span>
                    </div>
                    <p className="text-[#E8ECF8]">{issue.problem}</p>
                    <p className="text-xs text-[#8A94B2] mt-1">
                      Suggested fix: {issue.fix}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {residualRisks.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[#8A94B2] mb-2">
                Residual risks flagged by Devil&apos;s Advocate
              </p>
              <ul className="space-y-1.5 text-sm text-[#E8ECF8]/90 list-disc list-inside">
                {residualRisks.map((risk, idx) => (
                  <li key={idx}>{risk}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
