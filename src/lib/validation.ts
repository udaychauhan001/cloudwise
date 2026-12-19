import { CLOUDWISE_CONFIG, type VmTierId } from "@/config/cloudwise.config";
import type {
  ComplianceLevel,
  OpsExpertise,
  ScenarioInput,
  WorkloadProfile,
} from "@/lib/types";

const VM_TIERS = Object.keys(CLOUDWISE_CONFIG.iaas.vms) as VmTierId[];
const WORKLOAD_PROFILES: WorkloadProfile[] = ["steady", "spiky", "seasonal"];
const OPS_EXPERTISE_LEVELS: OpsExpertise[] = ["low", "medium", "high"];
const COMPLIANCE_LEVELS: ComplianceLevel[] = ["standard", "regulated", "strict"];

export type ValidationResult =
  | { ok: true; data: ScenarioInput }
  | { ok: false; error: string; details: string[] };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[]
): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

/**
 * Validates and normalizes an unknown JSON payload into a strongly typed ScenarioInput.
 */
export function validateScenarioInput(raw: unknown): ValidationResult {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      error: "Invalid workload payload.",
      details: ["Request body must be a JSON object."],
    };
  }

  const errors: string[] = [];

  let title: string | undefined;
  if (raw.title !== undefined) {
    if (typeof raw.title !== "string") {
      errors.push("title must be a string.");
    } else {
      const trimmed = raw.title.trim();
      if (trimmed.length > 120) {
        errors.push("title must be 120 characters or fewer.");
      } else if (trimmed.length > 0) {
        title = trimmed;
      }
    }
  }

  if (!isFiniteNonNegative(raw.users) || raw.users > 10_000_000) {
    errors.push("users must be a finite number between 0 and 10,000,000.");
  }

  if (!isEnumValue(raw.vmTier, VM_TIERS)) {
    errors.push(`vmTier must be one of: ${VM_TIERS.join(", ")}.`);
  }

  if (!Array.isArray(raw.hourlyRps) || raw.hourlyRps.length !== 24) {
    errors.push("hourlyRps must be an array of exactly 24 numbers.");
  } else {
    const invalidIndex = raw.hourlyRps.findIndex(
      (v) => !isFiniteNonNegative(v) || v > 1_000_000
    );
    if (invalidIndex !== -1) {
      errors.push(
        `hourlyRps[${invalidIndex}] must be a finite number between 0 and 1,000,000.`
      );
    }
  }

  if (!isFiniteNonNegative(raw.storageGb) || raw.storageGb > 10_000_000) {
    errors.push("storageGb must be a finite number between 0 and 10,000,000.");
  }

  if (!isFiniteNonNegative(raw.transferOutGb) || raw.transferOutGb > 10_000_000) {
    errors.push("transferOutGb must be a finite number between 0 and 10,000,000.");
  }

  if (!isEnumValue(raw.workloadProfile, WORKLOAD_PROFILES)) {
    errors.push(
      `workloadProfile must be one of: ${WORKLOAD_PROFILES.join(", ")}.`
    );
  }

  if (typeof raw.osControlRequired !== "boolean") {
    errors.push("osControlRequired must be a boolean.");
  }

  if (!isEnumValue(raw.teamOpsExpertise, OPS_EXPERTISE_LEVELS)) {
    errors.push(
      `teamOpsExpertise must be one of: ${OPS_EXPERTISE_LEVELS.join(", ")}.`
    );
  }

  if (typeof raw.hasLegacySystems !== "boolean") {
    errors.push("hasLegacySystems must be a boolean.");
  }

  if (!isEnumValue(raw.complianceLevel, COMPLIANCE_LEVELS)) {
    errors.push(
      `complianceLevel must be one of: ${COMPLIANCE_LEVELS.join(", ")}.`
    );
  }

  if (typeof raw.isSharedConsortium !== "boolean") {
    errors.push("isSharedConsortium must be a boolean.");
  }

  if (typeof raw.prefersTurnkeyApp !== "boolean") {
    errors.push("prefersTurnkeyApp must be a boolean.");
  }

  let growthMonthlyPercent: number | undefined;
  if (raw.growthMonthlyPercent !== undefined) {
    if (
      !isFiniteNonNegative(raw.growthMonthlyPercent) ||
      raw.growthMonthlyPercent > 100
    ) {
      errors.push("growthMonthlyPercent must be a number between 0 and 100.");
    } else {
      growthMonthlyPercent = raw.growthMonthlyPercent;
    }
  }

  let targetUtilization: number | undefined;
  if (raw.targetUtilization !== undefined) {
    if (
      typeof raw.targetUtilization !== "number" ||
      !Number.isFinite(raw.targetUtilization) ||
      raw.targetUtilization < 0.05 ||
      raw.targetUtilization > 1
    ) {
      errors.push("targetUtilization must be a number between 0.05 and 1.");
    } else {
      targetUtilization = raw.targetUtilization;
    }
  }

  let scaleUpDelayHours: number | undefined;
  if (raw.scaleUpDelayHours !== undefined) {
    if (
      typeof raw.scaleUpDelayHours !== "number" ||
      !Number.isInteger(raw.scaleUpDelayHours) ||
      raw.scaleUpDelayHours < 0 ||
      raw.scaleUpDelayHours > 24
    ) {
      errors.push("scaleUpDelayHours must be an integer between 0 and 24.");
    } else {
      scaleUpDelayHours = raw.scaleUpDelayHours;
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      error: "Invalid workload input.",
      details: errors,
    };
  }

  return {
    ok: true,
    data: {
      ...(title ? { title } : {}),
      users: raw.users as number,
      vmTier: raw.vmTier as VmTierId,
      hourlyRps: (raw.hourlyRps as number[]).map((n) => Math.round(n * 100) / 100),
      storageGb: raw.storageGb as number,
      transferOutGb: raw.transferOutGb as number,
      workloadProfile: raw.workloadProfile as WorkloadProfile,
      osControlRequired: raw.osControlRequired as boolean,
      teamOpsExpertise: raw.teamOpsExpertise as OpsExpertise,
      hasLegacySystems: raw.hasLegacySystems as boolean,
      complianceLevel: raw.complianceLevel as ComplianceLevel,
      isSharedConsortium: raw.isSharedConsortium as boolean,
      prefersTurnkeyApp: raw.prefersTurnkeyApp as boolean,
      ...(growthMonthlyPercent !== undefined ? { growthMonthlyPercent } : {}),
      ...(targetUtilization !== undefined ? { targetUtilization } : {}),
      ...(scaleUpDelayHours !== undefined ? { scaleUpDelayHours } : {}),
    },
  };
}

/**
 * Safely parses a JSON request body without throwing on malformed JSON.
 */
export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Request body must be valid JSON." };
  }
}

export function buildDefaultScenarioTitle(input: ScenarioInput): string {
  const vmLabel = CLOUDWISE_CONFIG.iaas.vms[input.vmTier].label;
  const profile =
    input.workloadProfile.charAt(0).toUpperCase() +
    input.workloadProfile.slice(1);
  return `${profile} Workload · ${vmLabel} · ${Math.round(input.users)} Users`;
}
