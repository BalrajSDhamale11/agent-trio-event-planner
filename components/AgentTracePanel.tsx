"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Compass,
  Hammer,
  Loader2,
  RotateCcw,
  Scale,
  TerminalSquare,
} from "lucide-react";
import type { TraceEvent } from "@/src/lib/types";

export interface TraceEntry {
  slotKey: string;
  event: TraceEvent;
}

interface AgentTracePanelProps {
  entries: TraceEntry[];
  isRunning: boolean;
  approved: boolean | null;
}

const AGENT_META: Record<
  TraceEvent["agent"],
  { label: string; color: string; bgTint: string; Icon: typeof Compass }
> = {
  mastermind: {
    label: "Mastermind",
    color: "#8B7CFF",
    bgTint: "rgba(139, 124, 255, 0.12)",
    Icon: Compass,
  },
  workhorse: {
    label: "Workhorse",
    color: "#2DD4BF",
    bgTint: "rgba(45, 212, 191, 0.12)",
    Icon: Hammer,
  },
  code: {
    label: "Code check",
    color: "#FFB547",
    bgTint: "rgba(255, 181, 71, 0.12)",
    Icon: TerminalSquare,
  },
  devil: {
    label: "Devil's Advocate",
    color: "#FF5C5C",
    bgTint: "rgba(255, 92, 92, 0.12)",
    Icon: Scale,
  },
};

export default function AgentTracePanel({
  entries,
  isRunning,
  approved,
}: AgentTracePanelProps) {
  const [isOpen, setIsOpen] = useState(true);

  // Auto-expand while running, default collapsed when done if desired or let user toggle
  const latestEntry = entries.length > 0 ? entries[entries.length - 1] : null;
  const completedCount = entries.filter((e) => e.event.status === "done").length;
  const totalExpectedSteps = 7; // Mastermind (1) + Workhorse parallel (3) + Code/Devil rounds (up to 3)
  const progressPercent = Math.min(
    100,
    Math.round((completedCount / totalExpectedSteps) * 100)
  );

  return (
    <section
      aria-labelledby="agent-trace-heading"
      aria-live="polite"
      className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="flex items-center gap-2 text-left group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF] rounded-lg p-1 -m-1"
          >
            <ChevronDown
              className={`w-4 h-4 text-[#8A94B2] transition-transform duration-200 ${
                isOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
            <div>
              <h2
                id="agent-trace-heading"
                className="text-lg font-semibold tracking-tight text-[#E8ECF8] group-hover:text-white transition-colors"
              >
                Agent Trace
              </h2>
              {/* One-line status summary in header */}
              <p className="text-xs text-[#8A94B2] mt-0.5 truncate max-w-[240px] sm:max-w-md">
                {isRunning && latestEntry
                  ? latestEntry.event.message
                  : approved === true
                    ? "Plan fully audited and approved."
                    : entries.length === 0
                      ? "Awaiting event brief submission."
                      : "Planning run completed with findings."}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {entries.length > 0 && (
            <div className="text-xs font-medium whitespace-nowrap shrink-0">
              {isRunning ? (
                <span className="inline-flex items-center gap-1.5 text-[#8B7CFF] animate-pulse">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Step {Math.min(completedCount + 1, totalExpectedSteps)} / {totalExpectedSteps} ({progressPercent}%)
                </span>
              ) : approved === true ? (
                <span className="inline-flex items-center gap-1.5 text-[#5BE49B]">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Approved
                </span>
              ) : approved === false ? (
                <span className="inline-flex items-center gap-1.5 text-[#FFB547]">
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Completed with open risks
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            {entries.length === 0 ? (
              <div className="py-6 text-center border-t border-[#243049] mt-4">
                <p className="text-sm text-[#8A94B2] max-w-md mx-auto">
                  Submit an event brief on the left to watch Mastermind assign tasks,
                  Workhorse draft deliverables in parallel, and Code check plus
                  Devil&apos;s Advocate audit the plan.
                </p>
              </div>
            ) : (
              <ol className="divide-y divide-[#243049] border-t border-[#243049] mt-4 pt-2">
                {entries.map(({ slotKey, event }) => {
                  const meta = AGENT_META[event.agent];
                  const AgentIcon = meta.Icon;
                  const isSentBack = event.status === "sent_back";
                  const isError = isSentBack && event.message.startsWith("Error:");
                  const isStepRunning = event.status === "running";

                  return (
                    <motion.li
                      key={slotKey}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className={`py-3 px-3 -mx-3 rounded-xl transition-colors ${
                        isSentBack ? "bg-[#FF5C5C]/[0.07]" : ""
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                              isStepRunning ? "animate-pulse" : ""
                            }`}
                            style={{
                              color: meta.color,
                              backgroundColor: meta.bgTint,
                            }}
                          >
                            <AgentIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            {meta.label}
                          </span>

                          <div className="min-w-0">
                            <p
                              className={`text-sm leading-snug ${
                                isError
                                  ? "text-[#FF5C5C] font-medium"
                                  : isSentBack
                                    ? "text-[#E8ECF8] font-medium"
                                    : "text-[#E8ECF8]"
                              }`}
                            >
                              {event.message}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs whitespace-nowrap shrink-0 pl-0 sm:pl-3">
                          <span className="text-[#8A94B2] tabular-nums">
                            {event.round === 0 ? "Draft" : `Round ${event.round}`}
                          </span>
                          <span aria-hidden="true" className="text-[#243049]">
                            /
                          </span>
                          {isStepRunning && (
                            <span className="inline-flex items-center gap-1 text-[#8B7CFF] font-medium">
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              Running
                            </span>
                          )}
                          {event.status === "done" && (
                            <span className="inline-flex items-center gap-1 text-[#5BE49B] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Passed
                            </span>
                          )}
                          {isError && (
                            <span className="inline-flex items-center gap-1 text-[#FF5C5C] font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              Error
                            </span>
                          )}
                          {isSentBack && !isError && (
                            <span className="inline-flex items-center gap-1 text-[#FF5C5C] font-semibold">
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              Sent back
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
