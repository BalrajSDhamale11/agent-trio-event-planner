import { GoogleGenAI, ThinkingLevel, Type, type Schema } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { DEVIL_PROMPT, MASTERMIND_PROMPT, WORKHORSE_PROMPT } from "@/src/prompts";
import { isValidDateString } from "@/src/lib/checks";
import type { Ctx, Deliverable, DevilOut, MastermindOut } from "@/src/lib/types";

const MODEL_CANDIDATES = [
  "gemini-4-hydrogen",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
] as const;

// Simple in-memory per-IP rate limiter (max 60 requests per hour)
const ipRequestLog = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000; // 1 hour
  const timestamps = ipRequestLog.get(ip) ?? [];
  const recent = timestamps.filter((t) => now - t < windowMs);
  if (recent.length >= 60) {
    ipRequestLog.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipRequestLog.set(ip, recent);
  return true;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Server GEMINI_API_KEY is not configured.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const MASTERMIND_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    assumptions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, enum: ["schedule", "budget", "checklist"] },
          instruction: { type: Type.STRING },
        },
        required: ["id", "instruction"],
      },
    },
  },
  required: ["assumptions", "steps"],
};

const WORKHORSE_SCHEMAS: Record<Deliverable, Schema> = {
  schedule: {
    type: Type.OBJECT,
    properties: {
      deliverable: { type: Type.STRING, enum: ["schedule"] },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            start: { type: Type.STRING, description: "24-hour HH:MM start time" },
            end: { type: Type.STRING, description: "24-hour HH:MM end time" },
            activity: { type: Type.STRING },
            note: { type: Type.STRING },
          },
          required: ["start", "end", "activity"],
        },
      },
    },
    required: ["deliverable", "items"],
  },
  budget: {
    type: Type.OBJECT,
    properties: {
      deliverable: { type: Type.STRING, enum: ["budget"] },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            amount: { type: Type.INTEGER, description: "Whole integer INR amount" },
            note: { type: Type.STRING },
          },
          required: ["category", "amount", "note"],
        },
      },
    },
    required: ["deliverable", "items"],
  },
  checklist: {
    type: Type.OBJECT,
    properties: {
      deliverable: { type: Type.STRING, enum: ["checklist"] },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            task: { type: Type.STRING },
            due: { type: Type.STRING, description: "YYYY-MM-DD date" },
            priority: { type: Type.STRING, enum: ["high", "medium", "low"] },
            note: { type: Type.STRING },
          },
          required: ["task", "due", "priority"],
        },
      },
    },
    required: ["deliverable", "items"],
  },
};

const DEVIL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    verdict: { type: Type.STRING, enum: ["approve", "revise"] },
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          target: { type: Type.STRING, enum: ["schedule", "budget", "checklist"] },
          severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
          problem: { type: Type.STRING },
          fix: { type: Type.STRING },
        },
        required: ["target", "severity", "problem", "fix"],
      },
    },
    risks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["verdict", "issues", "risks"],
};

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as Record<string, unknown>;
  const status = typeof record.status === "number" ? record.status : undefined;
  if (status === 429 || (status !== undefined && status >= 500 && status < 600)) {
    return true;
  }
  const message = typeof record.message === "string" ? record.message : String(err);
  return /\b(429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL)\b/i.test(
    message
  );
}

async function generateWithFallbackAndRetry(
  ai: GoogleGenAI,
  systemInstruction: string,
  contents: string,
  responseSchema: Schema
): Promise<string> {
  let lastError: unknown;

  for (const model of MODEL_CANDIDATES) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const config: Record<string, unknown> = {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
        };

        if (model === "gemini-4-hydrogen") {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }

        const response = await ai.models.generateContent({
          model,
          contents,
          config: config as any,
        });
        const text = (response.text ?? "").trim();
        if (!text) {
          throw new Error(`Model ${model} returned an empty response.`);
        }
        return text;
      } catch (err) {
        lastError = err;
        if (attempt === 0 && isRetryableError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          continue;
        }
        // If it's a retryable error or model failure, break retry loop to try next model candidate
        if (isRetryableError(err)) {
          break;
        }
        throw err;
      }
    }
  }

  throw new Error("The shared free quota is busy. Please click Retry in a minute.");
}

function validateCtx(rawCtx: unknown): { ok: true; ctx: Ctx } | { ok: false; error: string } {
  if (!rawCtx || typeof rawCtx !== "object") {
    return { ok: false, error: "Missing event context (ctx)." };
  }
  const c = rawCtx as Record<string, unknown>;
  const eventType = typeof c.eventType === "string" ? c.eventType.trim() : "";
  if (!eventType || eventType.length > 80) {
    return {
      ok: false,
      error: "eventType must be a non-empty string of at most 80 characters.",
    };
  }
  const date = typeof c.date === "string" ? c.date.trim() : "";
  if (!isValidDateString(date)) {
    return { ok: false, error: "date must be a valid YYYY-MM-DD date." };
  }
  const budget = Number(c.budget);
  if (!Number.isFinite(budget) || budget <= 0) {
    return { ok: false, error: "budget must be greater than 0." };
  }
  const guests = Number(c.guests);
  if (!Number.isFinite(guests) || guests < 1 || guests > 10000) {
    return { ok: false, error: "guests must be between 1 and 10000." };
  }
  const today = typeof c.today === "string" ? c.today.trim() : "";
  if (!isValidDateString(today)) {
    return { ok: false, error: "today must be a valid YYYY-MM-DD date." };
  }
  const daysUntilEvent = Number(c.daysUntilEvent);
  if (!Number.isFinite(daysUntilEvent)) {
    return { ok: false, error: "daysUntilEvent must be a finite number." };
  }

  return {
    ok: true,
    ctx: {
      eventType,
      date,
      budget: Math.round(budget),
      guests: Math.round(guests),
      today,
      daysUntilEvent: Math.round(daysUntilEvent),
    },
  };
}

export async function POST(req: NextRequest) {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 20 * 1024) {
    return NextResponse.json({ error: "Request too large." }, { status: 413 });
  }

  const forwardedFor = req.headers.get("x-forwarded-for");
  const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Demo limit reached for now. Please try again in a few minutes." },
      { status: 429 }
    );
  }

  let rawBodyText = "";
  try {
    rawBodyText = await req.text();
    if (rawBodyText.length > 20 * 1024) {
      return NextResponse.json({ error: "Request too large." }, { status: 413 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBodyText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }

  const { agent, ctx: rawCtx, payload } = body as {
    agent?: unknown;
    ctx?: unknown;
    payload?: Record<string, unknown>;
  };

  if (agent !== "mastermind" && agent !== "workhorse" && agent !== "devil") {
    return NextResponse.json(
      { error: 'agent must be "mastermind", "workhorse", or "devil".' },
      { status: 400 }
    );
  }

  const ctxCheck = validateCtx(rawCtx);
  if (!ctxCheck.ok) {
    return NextResponse.json({ error: ctxCheck.error }, { status: 400 });
  }
  const ctx = ctxCheck.ctx;

  let systemInstruction = "";
  let contents = "";
  let responseSchema: Schema;

  if (agent === "mastermind") {
    systemInstruction = MASTERMIND_PROMPT;
    contents = JSON.stringify(ctx);
    responseSchema = MASTERMIND_SCHEMA;
  } else if (agent === "workhorse") {
    const step = payload?.step as { id?: unknown; instruction?: unknown } | undefined;
    const deliverableId = step?.id;
    if (
      deliverableId !== "schedule" &&
      deliverableId !== "budget" &&
      deliverableId !== "checklist"
    ) {
      return NextResponse.json(
        { error: 'workhorse payload.step.id must be "schedule", "budget", or "checklist".' },
        { status: 400 }
      );
    }
    if (typeof step?.instruction !== "string" || !step.instruction.trim()) {
      return NextResponse.json(
        { error: "workhorse payload.step.instruction is required." },
        { status: 400 }
      );
    }

    systemInstruction = WORKHORSE_PROMPT;
    const userPayload: Record<string, unknown> = {
      event: ctx,
      step: { id: deliverableId, instruction: step.instruction.trim() },
    };
    if (payload?.previous !== undefined) {
      userPayload.previous = payload.previous;
    }
    if (payload?.critique !== undefined) {
      userPayload.critique = payload.critique;
    }
    contents = JSON.stringify(userPayload);
    responseSchema = WORKHORSE_SCHEMAS[deliverableId];
  } else {
    if (!payload?.plan || typeof payload.plan !== "object") {
      return NextResponse.json(
        { error: "devil payload.plan is required." },
        { status: 400 }
      );
    }
    systemInstruction = DEVIL_PROMPT;
    contents = JSON.stringify({
      event: ctx,
      plan: payload.plan,
      previousIssues: Array.isArray(payload.previousIssues)
        ? payload.previousIssues
        : [],
    });
    responseSchema = DEVIL_SCHEMA;
  }

  try {
    const ai = getAiClient();
    const rawJson = await generateWithFallbackAndRetry(
      ai,
      systemInstruction,
      contents,
      responseSchema
    );
    const parsed = JSON.parse(rawJson);

    if (!parsed || typeof parsed !== "object") {
      throw new Error(`Agent "${agent}" returned a non-object JSON response.`);
    }

    if (agent === "mastermind") {
      const out = parsed as Partial<MastermindOut>;
      if (!Array.isArray(out.assumptions)) {
        throw new Error('Mastermind response is missing the "assumptions" array.');
      }
      if (!Array.isArray(out.steps)) {
        throw new Error('Mastermind response is missing the "steps" array.');
      }
      const order: Deliverable[] = ["schedule", "budget", "checklist"];
      const stepMap = new Map(out.steps.map((s) => [s.id, s]));
      const orderedSteps = order
        .map((id) => stepMap.get(id))
        .filter((s): s is { id: Deliverable; instruction: string } => Boolean(s));
      return NextResponse.json({
        assumptions: out.assumptions,
        steps: orderedSteps.length === 3 ? orderedSteps : out.steps,
      });
    }

    if (agent === "devil") {
      const rawDevil = parsed as {
        verdict?: "approve" | "revise";
        issues?: {
          target: Deliverable;
          severity: "high" | "medium" | "low";
          problem: string;
          fix: string;
        }[];
        risks?: string[];
      };
      if (!Array.isArray(rawDevil.issues)) {
        throw new Error('Devil\'s Advocate response is missing the "issues" array.');
      }
      if (!Array.isArray(rawDevil.risks)) {
        throw new Error('Devil\'s Advocate response is missing the "risks" array.');
      }
      const issues = rawDevil.issues.slice(0, 6).map((issue) => ({
        ...issue,
        source: "devil" as const,
      }));
      const hasBlocking = issues.some(
        (i) => i.severity === "high" || i.severity === "medium"
      );
      const normalized: DevilOut = {
        verdict: hasBlocking ? "revise" : rawDevil.verdict === "revise" ? "revise" : "approve",
        issues,
        risks: rawDevil.risks.slice(0, 3),
      };
      return NextResponse.json(normalized);
    }

    const stepId = (payload?.step as { id: Deliverable }).id;
    const workhorseOut = parsed as { deliverable?: unknown; items?: unknown };
    if (!Array.isArray(workhorseOut.items)) {
      throw new Error(
        `Workhorse response for "${stepId}" is missing the "items" array.`
      );
    }

    return NextResponse.json({
      deliverable: stepId,
      items: workhorseOut.items,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[Agent Error] agent=${agent} message=${errorMessage}`);
    const message = errorMessage.includes("shared free quota")
      ? errorMessage
      : "Failed to invoke Gemini agent.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

