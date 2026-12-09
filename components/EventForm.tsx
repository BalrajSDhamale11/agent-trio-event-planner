"use client";

import { useState } from "react";
import { Calendar, IndianRupee, Users, ArrowRight } from "lucide-react";
import {
  addDaysToDateString,
  computeDaysUntilEvent,
  getTodayDateString,
  isValidDateString,
  validateEventInput,
} from "@/src/lib/checks";
import type { EventInput } from "@/src/lib/types";

const COMMON_EVENT_TYPES = [
  "Birthday party",
  "Housewarming",
  "Wedding reception",
  "Corporate offsite",
  "Team dinner",
  "College fest",
  "Baby shower",
  "Anniversary dinner",
  "Other",
] as const;

interface EventFormProps {
  isRunning: boolean;
  onSubmit: (input: EventInput) => void;
}

export default function EventForm({ isRunning, onSubmit }: EventFormProps) {
  const today = getTodayDateString();
  const [selectedType, setSelectedType] = useState<string>("Birthday party");
  const [customType, setCustomType] = useState<string>("");
  const [date, setDate] = useState<string>(() => addDaysToDateString(today, 14));
  const [budget, setBudget] = useState<string>("15000");
  const [guests, setGuests] = useState<string>("20");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const effectiveEventType =
    selectedType === "Other" ? customType : selectedType;

  const daysPreview =
    isValidDateString(date) && date >= today
      ? computeDaysUntilEvent(today, date)
      : null;

  function handleFillExample() {
    const sampleDate = addDaysToDateString(today, 11);
    setSelectedType("Birthday party");
    setCustomType("");
    setDate(sampleDate);
    setBudget("12000");
    setGuests("18");
    setErrors({});
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateEventInput(
      {
        eventType: effectiveEventType,
        date,
        budget: Number(budget),
        guests: Number(guests),
      },
      today
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    onSubmit(validation.data);
  }

  return (
    <section
      aria-labelledby="event-brief-heading"
      className="rounded-[16px] bg-[#131A2E] border border-[#243049] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2
            id="event-brief-heading"
            className="text-lg font-semibold tracking-tight text-[#E8ECF8]"
          >
            Event Brief
          </h2>
          <p className="text-sm text-[#8A94B2] mt-1">
            Set constraints for the team to plan and audit.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFillExample}
          disabled={isRunning}
          className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-[#8B7CFF] border border-[#243049] rounded-lg hover:bg-[#8B7CFF]/10 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF]"
        >
          Try an example
        </button>
      </div>

      <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
        {/* Event Type */}
        <div>
          <label
            htmlFor="event-type-select"
            className="block text-sm font-medium text-[#E8ECF8] mb-1.5"
          >
            Event type
          </label>
          <select
            id="event-type-select"
            value={selectedType}
            disabled={isRunning}
            onChange={(e) => {
              setSelectedType(e.target.value);
              if (errors.eventType) {
                setErrors((prev) => ({ ...prev, eventType: "" }));
              }
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1020] border border-[#243049] text-sm text-[#E8ECF8] focus:outline-none focus:border-[#8B7CFF] transition-colors disabled:opacity-60"
          >
            {COMMON_EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          {selectedType === "Other" && (
            <div className="mt-2.5">
              <label htmlFor="custom-event-type" className="block text-xs text-[#8A94B2] mb-1">
                Custom event type description
              </label>
              <input
                id="custom-event-type"
                type="text"
                maxLength={80}
                value={customType}
                disabled={isRunning}
                placeholder="Describe your event (max 80 chars)"
                onChange={(e) => {
                  setCustomType(e.target.value);
                  if (errors.eventType) {
                    setErrors((prev) => ({ ...prev, eventType: "" }));
                  }
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1020] border border-[#243049] text-sm text-[#E8ECF8] placeholder:text-[#8A94B2]/60 focus:outline-none focus:border-[#8B7CFF] transition-colors disabled:opacity-60"
              />
            </div>
          )}

          {errors.eventType && (
            <p className="mt-1.5 text-xs text-[#FF5C5C]" role="alert">
              {errors.eventType}
            </p>
          )}
        </div>

        {/* Event Date */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="event-date"
              className="text-sm font-medium text-[#E8ECF8]"
            >
              Event date
            </label>
            {daysPreview !== null && (
              <span className="text-xs text-[#8A94B2] tabular-nums">
                {daysPreview === 0
                  ? "Today"
                  : daysPreview === 1
                    ? "1 day away"
                    : `${daysPreview} days away`}
              </span>
            )}
          </div>
          <div className="relative">
            <Calendar
              className="w-4 h-4 text-[#8A94B2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="event-date"
              type="date"
              min={today}
              value={date}
              disabled={isRunning}
              onChange={(e) => {
                setDate(e.target.value);
                if (errors.date) {
                  setErrors((prev) => ({ ...prev, date: "" }));
                }
              }}
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B1020] border border-[#243049] text-sm text-[#E8ECF8] tabular-nums focus:outline-none focus:border-[#8B7CFF] transition-colors disabled:opacity-60"
            />
          </div>
          {errors.date && (
            <p className="mt-1.5 text-xs text-[#FF5C5C]" role="alert">
              {errors.date}
            </p>
          )}
        </div>

        {/* Budget & Guests */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="event-budget"
              className="block text-sm font-medium text-[#E8ECF8] mb-1.5"
            >
              Total budget (INR)
            </label>
            <div className="relative">
              <IndianRupee
                className="w-4 h-4 text-[#8A94B2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="event-budget"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={budget}
                disabled={isRunning}
                onChange={(e) => {
                  setBudget(e.target.value);
                  if (errors.budget) {
                    setErrors((prev) => ({ ...prev, budget: "" }));
                  }
                }}
                placeholder="15000"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B1020] border border-[#243049] text-sm text-[#E8ECF8] tabular-nums placeholder:text-[#8A94B2]/60 focus:outline-none focus:border-[#8B7CFF] transition-colors disabled:opacity-60"
              />
            </div>
            {errors.budget && (
              <p className="mt-1.5 text-xs text-[#FF5C5C]" role="alert">
                {errors.budget}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="event-guests"
              className="block text-sm font-medium text-[#E8ECF8] mb-1.5"
            >
              Guests
            </label>
            <div className="relative">
              <Users
                className="w-4 h-4 text-[#8A94B2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="event-guests"
                type="number"
                min={1}
                max={10000}
                step={1}
                inputMode="numeric"
                value={guests}
                disabled={isRunning}
                onChange={(e) => {
                  setGuests(e.target.value);
                  if (errors.guests) {
                    setErrors((prev) => ({ ...prev, guests: "" }));
                  }
                }}
                placeholder="20"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B1020] border border-[#243049] text-sm text-[#E8ECF8] tabular-nums placeholder:text-[#8A94B2]/60 focus:outline-none focus:border-[#8B7CFF] transition-colors disabled:opacity-60"
              />
            </div>
            {errors.guests && (
              <p className="mt-1.5 text-xs text-[#FF5C5C]" role="alert">
                {errors.guests}
              </p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={isRunning}
          className="w-full min-h-[44px] px-5 rounded-xl bg-[#8B7CFF] hover:bg-[#7A6AEF] text-[#0B1020] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF]"
        >
          <span>{isRunning ? "Agents planning..." : "Generate Event Plan"}</span>
          {!isRunning && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-[#243049] space-y-2 text-xs text-[#8A94B2]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#8B7CFF]">Mastermind</span>
          <span>Breaks task into 3 briefs</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#2DD4BF]">Workhorse</span>
          <span>Builds &amp; revises deliverables</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#FFB547]">Code check</span>
          <span>Verifies sums, times &amp; dates</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#FF5C5C]">Devil&apos;s Advocate</span>
          <span>Audits feasibility &amp; risks</span>
        </div>
      </div>
    </section>
  );
}
