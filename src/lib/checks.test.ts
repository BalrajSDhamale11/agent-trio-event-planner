import { describe, it, expect } from "vitest";
import { runCodeChecks } from "./checks";
import type { Ctx, Plan } from "./types";

const baseCtx: Ctx = {
  eventType: "Birthday party",
  date: "2026-12-20",
  budget: 10000,
  guests: 15,
  today: "2026-12-09",
  daysUntilEvent: 11,
};

const validPlan: Plan = {
  budget: [
    { category: "Food", amount: 5000, note: "Catering" },
    { category: "Cake", amount: 2000, note: "Birthday cake" },
    { category: "Decor", amount: 2000, note: "Balloons" },
    { category: "Contingency", amount: 1000, note: "Buffer" },
  ],
  schedule: [
    { start: "14:00", end: "15:00", activity: "Setup" },
    { start: "15:00", end: "16:00", activity: "Guest arrival" },
    { start: "16:00", end: "17:00", activity: "Games" },
    { start: "17:00", end: "18:00", activity: "Cake cutting" },
    { start: "18:00", end: "19:00", activity: "Dinner" },
    { start: "19:00", end: "20:00", activity: "Cleanup" },
  ],
  checklist: [
    { task: "Send invites", due: "2026-12-10", priority: "high", note: "Urgent" },
    { task: "Book cake", due: "2026-12-11", priority: "high", note: "Bakery" },
    { task: "Buy decor", due: "2026-12-12", priority: "medium", note: "Store" },
    { task: "Confirm menu", due: "2026-12-13", priority: "medium", note: "Catering" },
    { task: "Prepare playlist", due: "2026-12-14", priority: "low", note: "Music" },
    { task: "Test lights", due: "2026-12-15", priority: "low", note: "Check" },
    { task: "Buy drinks", due: "2026-12-16", priority: "medium", note: "Beverages" },
    { task: "Final check", due: "2026-12-18", priority: "high", note: "Review" },
  ],
};

describe("runCodeChecks", () => {
  it("passes when budget sums exactly to target", () => {
    const issues = runCodeChecks(validPlan, baseCtx);
    const budgetIssues = issues.filter((i) => i.target === "budget");
    expect(budgetIssues).toHaveLength(0);
  });

  it("fails when budget is off by 1", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      budget: [
        { category: "Food", amount: 5001, note: "Catering" },
        { category: "Cake", amount: 2000, note: "Birthday cake" },
        { category: "Decor", amount: 2000, note: "Balloons" },
        { category: "Contingency", amount: 1000, note: "Buffer" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const budgetIssues = issues.filter(
      (i) => i.target === "budget" && i.problem.includes("differs from the target budget")
    );
    expect(budgetIssues.length).toBeGreaterThan(0);
  });

  it("fails when budget has negative amount", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      budget: [
        { category: "Food", amount: 11000, note: "Catering" },
        { category: "Correction", amount: -1000, note: "Negative" },
        { category: "Cake", amount: 0, note: "None" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const budgetIssues = issues.filter(
      (i) => i.target === "budget" && i.problem.includes("invalid or negative amount")
    );
    expect(budgetIssues.length).toBeGreaterThan(0);
  });

  it("fails when schedule item has start >= end", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      schedule: [
        { start: "16:00", end: "15:00", activity: "Bad times" },
        { start: "15:00", end: "16:00", activity: "Arrival" },
        { start: "16:00", end: "17:00", activity: "Games" },
        { start: "17:00", end: "18:00", activity: "Cake" },
        { start: "18:00", end: "19:00", activity: "Dinner" },
        { start: "19:00", end: "20:00", activity: "Cleanup" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const scheduleIssues = issues.filter(
      (i) => i.target === "schedule" && i.problem.includes("not earlier than end")
    );
    expect(scheduleIssues.length).toBeGreaterThan(0);
  });

  it("fails when schedule items overlap", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      schedule: [
        { start: "14:00", end: "16:00", activity: "Setup" },
        { start: "15:30", end: "17:00", activity: "Overlap" },
        { start: "17:00", end: "18:00", activity: "Games" },
        { start: "18:00", end: "19:00", activity: "Cake" },
        { start: "19:00", end: "20:00", activity: "Dinner" },
        { start: "20:00", end: "21:00", activity: "Cleanup" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const scheduleIssues = issues.filter(
      (i) => i.target === "schedule" && i.problem.includes("overlap")
    );
    expect(scheduleIssues.length).toBeGreaterThan(0);
  });

  it("fails when schedule is out of chronological order", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      schedule: [
        { start: "16:00", end: "17:00", activity: "Games" },
        { start: "14:00", end: "15:00", activity: "Setup" },
        { start: "15:00", end: "16:00", activity: "Arrival" },
        { start: "17:00", end: "18:00", activity: "Cake" },
        { start: "18:00", end: "19:00", activity: "Dinner" },
        { start: "19:00", end: "20:00", activity: "Cleanup" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const scheduleIssues = issues.filter(
      (i) => i.target === "schedule" && i.problem.includes("out of chronological order")
    );
    expect(scheduleIssues.length).toBeGreaterThan(0);
  });

  it("fails when checklist due date is before today", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      checklist: [
        { task: "Past task", due: "2026-12-08", priority: "high", note: "Too early" },
        ...validPlan.checklist.slice(1),
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const checklistIssues = issues.filter(
      (i) => i.target === "checklist" && i.problem.includes("outside")
    );
    expect(checklistIssues.length).toBeGreaterThan(0);
  });

  it("fails when checklist due date is after the event date", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      checklist: [
        ...validPlan.checklist,
        { task: "Future task", due: "2026-12-25", priority: "low", note: "Too late" },
      ],
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const checklistIssues = issues.filter(
      (i) => i.target === "checklist" && i.problem.includes("outside")
    );
    expect(checklistIssues.length).toBeGreaterThan(0);
  });

  it("fails when schedule has 5 items (below minimum 6)", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      schedule: validPlan.schedule.slice(0, 5),
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const scheduleIssues = issues.filter(
      (i) => i.target === "schedule" && i.problem.includes("outside the required 6-14 item range")
    );
    expect(scheduleIssues.length).toBeGreaterThan(0);
  });

  it("fails when schedule has 15 items (above maximum 14)", () => {
    const extraItem = { start: "21:00", end: "21:30", activity: "Extra" };
    const invalidPlan: Plan = {
      ...validPlan,
      schedule: [...validPlan.schedule, ...Array(10).fill(extraItem)].slice(0, 15),
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const scheduleIssues = issues.filter(
      (i) => i.target === "schedule" && i.problem.includes("outside the required 6-14 item range")
    );
    expect(scheduleIssues.length).toBeGreaterThan(0);
  });

  it("fails when checklist has 7 items (below minimum 8)", () => {
    const invalidPlan: Plan = {
      ...validPlan,
      checklist: validPlan.checklist.slice(0, 7),
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const checklistIssues = issues.filter(
      (i) => i.target === "checklist" && i.problem.includes("outside the required 8-15 task range")
    );
    expect(checklistIssues.length).toBeGreaterThan(0);
  });

  it("fails when checklist has 16 items (above maximum 15)", () => {
    const extraTask = { task: "Extra task", due: "2026-12-15", priority: "low" as const };
    const invalidPlan: Plan = {
      ...validPlan,
      checklist: [...validPlan.checklist, ...Array(9).fill(extraTask)].slice(0, 16),
    };
    const issues = runCodeChecks(invalidPlan, baseCtx);
    const checklistIssues = issues.filter(
      (i) => i.target === "checklist" && i.problem.includes("outside the required 8-15 task range")
    );
    expect(checklistIssues.length).toBeGreaterThan(0);
  });

  it("returns no issues for a fully valid plan", () => {
    const issues = runCodeChecks(validPlan, baseCtx);
    expect(issues).toHaveLength(0);
  });
});
