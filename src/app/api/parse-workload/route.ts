import type { VmTierId } from "@/config/cloudwise.config";
import type {
  ComplianceLevel,
  OpsExpertise,
  ScenarioInput,
  WorkloadProfile,
} from "@/lib/types";
import { parseJsonBody, validateScenarioInput } from "@/lib/validation";

const HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";
const DEFAULT_HF_MODEL = "Qwen/Qwen2.5-7B-Instruct";
const HF_TIMEOUT_MS = 8_000;

function generateHourlyRpsCurve(
  profile: WorkloadProfile,
  peakRps: number
): number[] {
  const safePeak = Math.max(10, Math.round(peakRps));

  if (profile === "steady") {
    return Array.from({ length: 24 }, (_, h) => {
      const wave = 0.86 + 0.14 * Math.sin(((h - 6) / 24) * Math.PI * 2);
      return Math.round(safePeak * Math.max(0.75, Math.min(1, wave)));
    });
  }

  if (profile === "seasonal") {
    const multipliers = [
      0.22, 0.2, 0.18, 0.18, 0.22, 0.3, 0.42, 0.56, 0.72, 0.85, 0.92, 0.96,
      0.88, 0.82, 0.78, 0.84, 0.9, 0.98, 1.0, 0.95, 0.78, 0.58, 0.38, 0.28,
    ];
    return multipliers.map((m) => Math.max(1, Math.round(safePeak * m)));
  }

  // spiky
  const multipliers = [
    0.1, 0.08, 0.08, 0.08, 0.1, 0.14, 0.2, 0.32, 0.55, 0.9, 1.0, 0.62,
    0.4, 0.35, 0.48, 0.72, 0.85, 0.95, 0.88, 0.5, 0.28, 0.18, 0.14, 0.12,
  ];
  return multipliers.map((m) => Math.max(1, Math.round(safePeak * m)));
}

function parseNumberWithScale(
  rawValue: string,
  unit?: string
): number | null {
  const cleaned = Number.parseFloat(rawValue.replace(/,/g, ""));
  if (!Number.isFinite(cleaned) || cleaned < 0) return null;
  const normalizedUnit = unit?.toLowerCase() ?? "";
  if (normalizedUnit === "k") return Math.round(cleaned * 1_000);
  if (normalizedUnit === "m") return Math.round(cleaned * 1_000_000);
  if (normalizedUnit === "tb") return Math.round(cleaned * 1_024);
  return Math.round(cleaned);
}

function hasAny(text: string, keywords: readonly string[]): boolean {
  return keywords.some((kw) => text.includes(kw));
}

function parseWorkloadDeterministic(prompt: string): {
  input: ScenarioInput;
  matchedPreset: string;
} {
  const text = prompt.toLowerCase();

  let matchedPreset = "General Web Application";
  let users = 120;
  let peakRps = 220;
  let storageGb = 250;
  let transferOutGb = 400;
  let workloadProfile: WorkloadProfile = "spiky";
  let vmTier: VmTierId = "medium";
  let osControlRequired = false;
  let teamOpsExpertise: OpsExpertise = "medium";
  let hasLegacySystems = false;
  let complianceLevel: ComplianceLevel = "standard";
  let isSharedConsortium = false;
  let prefersTurnkeyApp = false;

  // Named presets
  if (hasAny(text, ["flash sale", "ecommerce", "e-commerce", "shopping", "ticket", "booking", "diwali", "black friday"])) {
    matchedPreset = "E-Commerce Flash Sale";
    users = 500;
    peakRps = 480;
    storageGb = 600;
    transferOutGb = 1200;
    workloadProfile = "spiky";
    vmTier = "large";
    teamOpsExpertise = "medium";
  } else if (hasAny(text, ["bank", "fintech", "payment", "rbi", "pci", "insurance"])) {
    matchedPreset = "Regulated Fintech / Banking";
    users = 300;
    peakRps = 320;
    storageGb = 1000;
    transferOutGb = 600;
    workloadProfile = "steady";
    vmTier = "large";
    osControlRequired = true;
    hasLegacySystems = true;
    complianceLevel = "strict";
    teamOpsExpertise = "high";
  } else if (hasAny(text, ["hospital", "healthcare", "clinic", "medical", "hipaa", "patient"])) {
    matchedPreset = "Healthcare / HIPAA System";
    users = 200;
    peakRps = 160;
    storageGb = 1200;
    transferOutGb = 350;
    workloadProfile = "steady";
    vmTier = "medium";
    complianceLevel = "strict";
    hasLegacySystems = true;
    teamOpsExpertise = "medium";
  } else if (hasAny(text, ["university", "college", "campus", "consortium", "research", "school", "exam", "result"])) {
    matchedPreset = "Academic / Campus Portal";
    users = 250;
    peakRps = hasAny(text, ["exam", "result"]) ? 550 : 240;
    storageGb = 400;
    transferOutGb = 800;
    workloadProfile = hasAny(text, ["exam", "result"]) ? "spiky" : "seasonal";
    vmTier = "medium";
    isSharedConsortium = hasAny(text, ["consortium", "shared", "multi-college", "universities"]);
    teamOpsExpertise = "low";
  } else if (hasAny(text, ["startup", "mvp", "saas", "crm", "internal tool", "dashboard", "blog", "portfolio"])) {
    matchedPreset = "Turnkey Startup / Internal App";
    users = 60;
    peakRps = 110;
    storageGb = 100;
    transferOutGb = 180;
    workloadProfile = "steady";
    vmTier = "small";
    prefersTurnkeyApp = true;
    teamOpsExpertise = "low";
  } else if (hasAny(text, ["erp", "sap", "mainframe", "legacy", "enterprise"])) {
    matchedPreset = "Enterprise Hybrid Migration";
    users = 400;
    peakRps = 280;
    storageGb = 900;
    transferOutGb = 500;
    workloadProfile = "steady";
    vmTier = "medium";
    hasLegacySystems = true;
    osControlRequired = true;
    complianceLevel = "regulated";
    teamOpsExpertise = "high";
  }

  // Keyword overrides
  if (hasAny(text, ["spiky", "spike", "burst", "viral", "surge", "flash"])) {
    workloadProfile = "spiky";
  } else if (hasAny(text, ["seasonal", "semester", "festival", "campaign", "holiday"])) {
    workloadProfile = "seasonal";
  } else if (hasAny(text, ["steady", "constant", "consistent", "24x7", "24/7", "flat"])) {
    workloadProfile = "steady";
  }

  if (hasAny(text, ["strict", "hipaa", "pci", "rbi", "classified", "government", "govt", "defense", "sovereign"])) {
    complianceLevel = "strict";
  } else if (hasAny(text, ["regulated", "gdpr", "audit", "compliance", "finance", "iso"])) {
    complianceLevel = "regulated";
  }

  if (hasAny(text, ["legacy", "on-prem", "on prem", "on-premise", "erp", "mainframe", "sap", "hybrid"])) {
    hasLegacySystems = true;
  }

  if (hasAny(text, ["consortium", "inter-agency", "multi-org", "shared cloud", "community cloud"])) {
    isSharedConsortium = true;
  }

  if (hasAny(text, ["custom os", "kernel", "root access", "kubernetes", "k8s", "bare metal", "iaas", "custom network"])) {
    osControlRequired = true;
    prefersTurnkeyApp = false;
  } else if (hasAny(text, ["turnkey", "ready-made", "no-code", "zero ops", "off-the-shelf", "saas"])) {
    prefersTurnkeyApp = true;
    osControlRequired = false;
  }

  if (hasAny(text, ["senior", "devops", "sre", "platform team", "experienced"])) {
    teamOpsExpertise = "high";
  } else if (hasAny(text, ["beginner", "no devops", "no ops", "small team", "student", "tiny team"])) {
    teamOpsExpertise = "low";
  }

  // Numeric extraction from prompt
  const usersMatch = text.match(/(\d[\d,.]*)\s*(k|m)?\s*(?:users?|students?|employees?|customers?|seats?)/i);
  if (usersMatch) {
    const parsed = parseNumberWithScale(usersMatch[1], usersMatch[2]);
    if (parsed !== null && parsed > 0) users = Math.min(parsed, 1_000_000);
  }

  const rpsMatch = text.match(/(\d[\d,.]*)\s*(k)?\s*(?:req(?:uests)?\s*(?:per\s*sec(?:ond)?|\/s(?:ec)?)|rps)/i);
  if (rpsMatch) {
    const parsed = parseNumberWithScale(rpsMatch[1], rpsMatch[2]);
    if (parsed !== null && parsed > 0) peakRps = Math.min(parsed, 100_000);
  }

  const storageMatch = text.match(/(\d[\d,.]*)\s*(tb|gb)\s*(?:of\s*)?(?:storage|disk|data|database|db|files?|media)/i);
  if (storageMatch) {
    const parsed = parseNumberWithScale(storageMatch[1], storageMatch[2]);
    if (parsed !== null && parsed > 0) storageGb = Math.min(parsed, 1_000_000);
  }

  const transferMatch = text.match(/(\d[\d,.]*)\s*(tb|gb)\s*(?:of\s*)?(?:egress|transfer|outbound|bandwidth)/i);
  if (transferMatch) {
    const parsed = parseNumberWithScale(transferMatch[1], transferMatch[2]);
    if (parsed !== null && parsed > 0) transferOutGb = Math.min(parsed, 1_000_000);
  }

  // Choose VM tier based on peak RPS unless explicitly named
  if (text.includes("vm small") || text.includes("small vm")) {
    vmTier = "small";
  } else if (text.includes("vm large") || text.includes("large vm")) {
    vmTier = "large";
  } else if (text.includes("vm medium") || text.includes("medium vm")) {
    vmTier = "medium";
  } else if (peakRps <= 70) {
    vmTier = "small";
  } else if (peakRps <= 280) {
    vmTier = "medium";
  } else {
    vmTier = "large";
  }

  const input: ScenarioInput = {
    title: matchedPreset,
    users,
    vmTier,
    hourlyRps: generateHourlyRpsCurve(workloadProfile, peakRps),
    storageGb,
    transferOutGb,
    workloadProfile,
    osControlRequired,
    teamOpsExpertise,
    hasLegacySystems,
    complianceLevel,
    isSharedConsortium,
    prefersTurnkeyApp,
  };

  return { input, matchedPreset };
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;

  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

async function tryParseWithHuggingFace(
  prompt: string,
  fallback: ScenarioInput,
  apiKey: string
): Promise<ScenarioInput | null> {
  const modelUrl = process.env.HUGGINGFACE_MODEL_URL?.trim() || HF_ROUTER_URL;
  const model = process.env.HUGGINGFACE_MODEL?.trim() || DEFAULT_HF_MODEL;

  const systemPrompt = [
    "You convert a plain-English cloud workload description into a single JSON object.",
    "Output ONLY valid JSON matching these keys:",
    "title (string), users (number), vmTier ('small'|'medium'|'large'),",
    "hourlyRps (array of exactly 24 non-negative numbers),",
    "storageGb (number), transferOutGb (number),",
    "workloadProfile ('steady'|'spiky'|'seasonal'),",
    "osControlRequired (boolean), teamOpsExpertise ('low'|'medium'|'high'),",
    "hasLegacySystems (boolean), complianceLevel ('standard'|'regulated'|'strict'),",
    "isSharedConsortium (boolean), prefersTurnkeyApp (boolean).",
  ].join(" ");

  try {
    const response = await fetch(modelUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        temperature: 0.1,
        max_tokens: 500,
      }),
      signal: AbortSignal.timeout(HF_TIMEOUT_MS),
    });

    if (!response.ok) {
      return null;
    }

    const payload: unknown = await response.json();
    const content = (
      payload as { choices?: Array<{ message?: { content?: unknown } }> }
    )?.choices?.[0]?.message?.content;

    if (typeof content !== "string") {
      return null;
    }

    const extracted = extractJsonObject(content);
    if (!extracted) {
      return null;
    }

    // Merge onto fallback defaults and validate strictly.
    const merged = {
      ...fallback,
      ...extracted,
    };

    const validated = validateScenarioInput(merged);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok || typeof parsedBody.data !== "object" || parsedBody.data === null) {
      const { input, matchedPreset } = parseWorkloadDeterministic("");
      return Response.json(
        {
          source: "fallback",
          matchedPreset,
          note: "Missing or invalid JSON body — returned a default workload template.",
          input,
        },
        { status: 200 }
      );
    }

    const record = parsedBody.data as Record<string, unknown>;
    const rawPrompt =
      typeof record.prompt === "string"
        ? record.prompt
        : typeof record.text === "string"
          ? record.text
          : typeof record.description === "string"
            ? record.description
            : "";
    const prompt = rawPrompt.trim().slice(0, 2_000);

    const { input: fallbackInput, matchedPreset } =
      parseWorkloadDeterministic(prompt);

    if (!prompt) {
      return Response.json(
        {
          source: "fallback",
          matchedPreset,
          note: "Empty prompt — returned a default workload template.",
          input: fallbackInput,
        },
        { status: 200 }
      );
    }

    const apiKey = process.env.HUGGINGFACE_API_KEY?.trim();
    if (apiKey) {
      const hfInput = await tryParseWithHuggingFace(prompt, fallbackInput, apiKey);
      if (hfInput) {
        return Response.json(
          {
            source: "huggingface",
            input: hfInput,
          },
          { status: 200 }
        );
      }

      return Response.json(
        {
          source: "fallback",
          matchedPreset,
          note: "Hugging Face inference unavailable — used deterministic keyword/preset parser.",
          input: fallbackInput,
        },
        { status: 200 }
      );
    }

    return Response.json(
      {
        source: "fallback",
        matchedPreset,
        note: "HUGGINGFACE_API_KEY not set — used deterministic keyword/preset parser.",
        input: fallbackInput,
      },
      { status: 200 }
    );
  } catch {
    // Guarantee this route never returns 500.
    const { input, matchedPreset } = parseWorkloadDeterministic("");
    return Response.json(
      {
        source: "fallback",
        matchedPreset,
        note: "Recovered with deterministic default workload.",
        input,
      },
      { status: 200 }
    );
  }
}
