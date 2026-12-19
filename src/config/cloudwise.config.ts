/**
 * Single source of truth for ABES Cloud Hackathon 2026 — Problem 2 (CloudWise).
 * All costs are in INR (₹).
 */

export const CLOUDWISE_CONFIG = {
  hackathon: "ABES Cloud Hackathon 2026",
  problem: 2,
  currency: "INR",
  currencySymbol: "₹",

  autoscaling: {
    targetUtilization: 0.7,
    minInstances: 1,
    scaleUpDelayHours: 1,
  },

  billing: {
    monthHours: 720,
    storagePerGbMonth: 2,
    transferOutPerGb: 5,
  },

  iaas: {
    vms: {
      small: {
        id: "small",
        label: "VM Small",
        hourlyRate: 4,
        capacityRps: 100,
      },
      medium: {
        id: "medium",
        label: "VM Medium",
        hourlyRate: 8,
        capacityRps: 200,
      },
      large: {
        id: "large",
        label: "VM Large",
        hourlyRate: 16,
        capacityRps: 400,
      },
    },
    reserved: {
      discountMultiplier: 0.6,
      commitmentHours: 720,
    },
  },

  paas: {
    hourlyRate: 6,
    capacityRps: 150,
  },

  saas: {
    perUserPerMonth: 150,
  },

  onPrem: {
    capexTotal: 240_000,
    amortizationMonths: 36,
    monthlyOpex: 3_000,
    capacityRps: 400,
  },
} as const;

export type CloudWiseConfig = typeof CLOUDWISE_CONFIG;
export type VmTierId = keyof typeof CLOUDWISE_CONFIG.iaas.vms;
export type VmTierConfig = (typeof CLOUDWISE_CONFIG.iaas.vms)[VmTierId];
