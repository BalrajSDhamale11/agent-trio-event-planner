# The Agent Trio: AI Event Planner

Enter an event type, date, budget and guest count. Three AI agents plan it, check it and fix it.

**Live demo:** https://the-agent-trio-ai-event-planner.ai.studio
**Built solo for:** PromptWars x Syntax Squad, 9 Dec 2026

## Chosen vertical
Event planning (college fests, workshops, birthday parties).

## What it does
Input: event type, date, budget (INR) and number of guests.
Output: a schedule, a budget split and a checklist, each reviewed by an agent that sends weak work back for fixes. Figures are estimates, not quotes.

## Approach and logic
1. **Mastermind** splits the request into three steps (schedule, budget, checklist) with instructions tailored to the event, and states its assumptions.
2. **Workhorse** builds each deliverable as structured JSON. The three builds run in parallel.
3. **Code checks** verify the maths in plain code: the budget sums exactly to the total, no negative amounts, schedule times are ordered and do not overlap, checklist dates fall between today and the event date, and item counts are in range.
4. **Devil's Advocate** reviews for judgment problems (unrealistic budget, missing meals or cleanup, forgotten tasks, tasks due too late). Any issue is sent back to Workhorse. There are up to 2 revision rounds, and the loop stops early when everything passes.
5. Anything unresolved is shown as **Known risks**, never hidden.

## How it works
- Next.js (TypeScript) app. The browser runs the agent loop and calls one server route, `POST /api/agent`, once per agent call.
- Gemini is called only on the server. The API key is a server-side secret and never reaches the browser.
- The route validates input, caps request bodies at 20 KB, whitelists agent names, retries once and then falls back across models (`gemini-4-hydrogen`, `gemini-flash-latest`, `gemini-flash-lite-latest`), and applies an in-memory per-IP rate limit (60 calls per hour).
- Accessibility: labelled form fields, ARIA tabs with arrow-key support, visible focus rings, a live region for the agent trace, icons and text (not colour alone) for states, and reduced-motion support.

## Assumptions
- Currency is INR, and the event is in India.
- If venue, start time or duration are unknown, Mastermind picks sensible defaults and lists them.
- The app has no live price data, so all money figures are rough estimates.
- The shared free-tier API quota is limited. If it is busy, the app shows a friendly message and a Retry button.
- The rate limit is in-memory, so it resets when the server restarts.

## Key prompts
The three agent prompts (Mastermind, Workhorse, Devil's Advocate) are in [`src/prompts.ts`](src/prompts.ts). Each has Role, Context, Constraints, Example and Output Format sections.

## Tests
```bash
npm install
npm test
```
13 unit tests cover the deterministic checks in `src/lib/checks.ts`. They do not call the network.

## Run locally
```bash
git clone https://github.com/BalrajSDhamale11/agent-trio-event-planner.git
cd agent-trio-event-planner
npm install
cp .env.example .env.local   # set GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

## How it was built
Built in Google AI Studio Build mode with Gemini 4 Hydrogen in 7 prompts: the main build, a crash fix, quota protection with model fallback, UI and accessibility polish, unit tests, security hardening, and a mobile tab fix. Total build time: [HH:MM, from your first prompt to now].
