import type { ScenarioInput } from "@/lib/types";

export interface WorkloadPreset {
  id: string;
  label: string;
  tagline: string;
  input: ScenarioInput;
}

/**
 * Built-in presets required for CloudWise demos and rapid testing.
 */
export const WORKLOAD_PRESETS: WorkloadPreset[] = [
  {
    id: "college-erp",
    label: "College ERP",
    tagline: "Campus portal with 9–5 classes, exam-result spikes & on-campus DB",
    input: {
      title: "College ERP",
      users: 450,
      vmTier: "medium",
      hourlyRps: [
        18, 12, 10, 10, 15, 28, 60, 130, 260, 390, 420, 310,
        220, 290, 340, 280, 190, 120, 95, 80, 65, 45, 30, 22,
      ],
      storageGb: 500,
      transferOutGb: 650,
      workloadProfile: "seasonal",
      osControlRequired: false,
      teamOpsExpertise: "low",
      hasLegacySystems: true,
      complianceLevel: "regulated",
      isSharedConsortium: true,
      prefersTurnkeyApp: false,
      growthMonthlyPercent: 2,
    },
  },
  {
    id: "food-delivery",
    label: "Food Delivery",
    tagline: "Sharp lunch & dinner order bursts with high egress & public cloud scale",
    input: {
      title: "Food Delivery",
      users: 1200,
      vmTier: "large",
      hourlyRps: [
        65, 45, 30, 25, 28, 40, 75, 130, 180, 210, 290, 520,
        680, 540, 260, 185, 210, 340, 610, 790, 720, 460, 240, 120,
      ],
      storageGb: 850,
      transferOutGb: 1800,
      workloadProfile: "spiky",
      osControlRequired: false,
      teamOpsExpertise: "medium",
      hasLegacySystems: false,
      complianceLevel: "standard",
      isSharedConsortium: false,
      prefersTurnkeyApp: false,
      growthMonthlyPercent: 4,
    },
  },
];

export const DEFAULT_WORKLOAD_INPUT: ScenarioInput = WORKLOAD_PRESETS[0].input;
