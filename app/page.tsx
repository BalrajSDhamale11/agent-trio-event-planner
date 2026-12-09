"use client";

import { useCallback, useRef, useState } from "react";
import { Clock, Wallet, ListChecks } from "lucide-react";
import EventForm from "@/components/EventForm";
import AgentTracePanel, { type TraceEntry } from "@/components/AgentTracePanel";
import PlanDeliverables from "@/components/PlanDeliverables";
import { ErrorToast } from "@/components/ErrorToast";
import { runEventPlannerOrchestration } from "@/src/lib/orchestrator";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Ctx, Deliverable, EventInput, Issue, Plan } from "@/src/lib/types";

export default function HomePage() {
  const [traceEntries, setTraceEntries] = useState<TraceEntry[]>([]);
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [plan, setPlan] = useState<Partial<Plan> | null>(null);
  const [unresolvedIssues, setUnresolvedIssues] = useState<Issue[]>([]);
  const [residualRisks, setResidualRisks] = useState<string[]>([]);
  const [approved, setApproved] = useState<boolean | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Deliverable>("schedule");

  const isMobile = useIsMobile();
  const lastInputRef = useRef<EventInput | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const executePlan = useCallback(async (input: EventInput) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    lastInputRef.current = input;
    setIsRunning(true);
    setError(null);
    setTraceEntries([]);
    setCtx(null);
    setAssumptions([]);
    setPlan(null);
    setUnresolvedIssues([]);
    setResidualRisks([]);
    setApproved(null);

    try {
      const result = await runEventPlannerOrchestration(
        input,
        {
          onTrace: (event, slotKey) => {
            setTraceEntries((prev) => {
              const existingIdx = prev.findIndex((e) => e.slotKey === slotKey);
              if (existingIdx >= 0) {
                const next = [...prev];
                next[existingIdx] = { slotKey, event };
                return next;
              }
              return [...prev, { slotKey, event }];
            });
          },
          onPartialUpdate: (partial) => {
            if (partial.assumptions) {
              setAssumptions(partial.assumptions);
            }
            if (partial.plan) {
              setPlan((prev) => ({ ...prev, ...partial.plan }));
            }
          },
        },
        controller.signal
      );

      setCtx(result.ctx);
      setAssumptions(result.assumptions);
      setPlan(result.plan);
      setUnresolvedIssues(result.unresolvedIssues);
      setResidualRisks(result.residualRisks);
      setApproved(result.approved);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong while generating the plan.";
      setTraceEntries((prev) =>
        prev.map((entry) =>
          entry.event.status === "running"
            ? {
                ...entry,
                event: {
                  ...entry.event,
                  status: "sent_back",
                  message: `Error: ${message}`,
                },
              }
            : entry
        )
      );
      setError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        setIsRunning(false);
      }
    }
  }, []);

  const handleRetry = useCallback(() => {
    if (lastInputRef.current && !isRunning) {
      void executePlan(lastInputRef.current);
    }
  }, [executePlan, isRunning]);

  const hasPlan =
    plan &&
    ((plan.schedule && plan.schedule.length > 0) ||
      (plan.budget && plan.budget.length > 0) ||
      (plan.checklist && plan.checklist.length > 0));

  return (
    <div className={`min-h-screen flex flex-col bg-[#0B1020] text-[#E8ECF8] ${isMobile && hasPlan ? "pb-24" : ""}`}>
      {/* Header */}
      <header className="border-b border-[#243049]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#E8ECF8]">
            The Agent Trio — AI Event Planner
          </h1>
          <p className="text-sm text-[#8A94B2]">
            Mastermind plans, Workhorse builds, Devil&apos;s Advocate &amp; Code
            check audit.
          </p>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 min-w-0">
            <EventForm isRunning={isRunning} onSubmit={executePlan} />
          </div>

          <div className="lg:col-span-8 min-w-0 space-y-6">
            <AgentTracePanel
              entries={traceEntries}
              isRunning={isRunning}
              approved={approved}
            />

            <PlanDeliverables
              ctx={ctx}
              assumptions={assumptions}
              plan={plan}
              unresolvedIssues={unresolvedIssues}
              residualRisks={residualRisks}
              isRunning={isRunning}
              error={error}
              onRetry={handleRetry}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#243049] mt-auto">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#8A94B2] flex items-center justify-between">
          <span>Figures are estimates, not quotes.</span>
          <span className="tabular-nums">All budgets in INR</span>
        </div>
      </footer>

      {/* Fixed bottom tab bar on mobile when plan is ready */}
      {isMobile && hasPlan && (
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 bg-[#131A2E]/95 backdrop-blur-md border-t border-[#243049] px-4 py-2 flex items-center justify-around"
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab("schedule");
              window.scrollTo({ top: 350, behavior: "smooth" });
            }}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl min-h-[44px] min-w-[44px] justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
              activeTab === "schedule" ? "text-[#8B7CFF]" : "text-[#8A94B2]"
            }`}
          >
            <Clock className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Schedule</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("budget");
              window.scrollTo({ top: 350, behavior: "smooth" });
            }}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl min-h-[44px] min-w-[44px] justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
              activeTab === "budget" ? "text-[#8B7CFF]" : "text-[#8A94B2]"
            }`}
          >
            <Wallet className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Budget</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("checklist");
              window.scrollTo({ top: 350, behavior: "smooth" });
            }}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl min-h-[44px] min-w-[44px] justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] ${
              activeTab === "checklist" ? "text-[#8B7CFF]" : "text-[#8A94B2]"
            }`}
          >
            <ListChecks className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold">Checklist</span>
          </button>
        </nav>
      )}

      {/* Dismissible Error Toast */}
      <ErrorToast error={error} onDismiss={() => setError(null)} />
    </div>
  );
}
