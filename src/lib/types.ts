import type { VmTierId } from "@/config/cloudwise.config";

export type ServiceModel = "IaaS" | "PaaS" | "SaaS";

export type DeploymentModel = "Public" | "Private" | "Hybrid" | "Community";

export type WorkloadProfile = "steady" | "spiky" | "seasonal";

export type OpsExpertise = "low" | "medium" | "high";

export type ComplianceLevel = "standard" | "regulated" | "strict";

export type CostOptionId =
  | "on_demand_iaas"
  | "reserved_iaas"
  | "paas"
  | "saas"
  | "on_prem";

export type CloudOptionId = Exclude<CostOptionId, "on_prem">;

/**
 * Input parameters describing a CloudWise workload scenario.
 */
export interface ScenarioInput {
  title?: string;
  /** Active monthly users (used primarily for SaaS per-user pricing). */
  users: number;
  /** Selected VM tier for IaaS calculations and elasticity simulation. */
  vmTier: VmTierId;
  /** 24 hourly request-per-second values (index 0..23). */
  hourlyRps: number[];
  /** Persistent storage requirement in GB per month. */
  storageGb: number;
  /** Outbound data transfer (egress) in GB per month. */
  transferOutGb: number;
  /** Characteristic traffic pattern. */
  workloadProfile: WorkloadProfile;
  /** True if the workload requires custom OS, kernel, or network-level control. */
  osControlRequired: boolean;
  /** Team's cloud/infrastructure operations maturity. */
  teamOpsExpertise: OpsExpertise;
  /** True if integrating with existing on-premises or legacy systems. */
  hasLegacySystems: boolean;
  /** Regulatory and data residency compliance level. */
  complianceLevel: ComplianceLevel;
  /** True if infrastructure is shared across a consortium of organizations. */
  isSharedConsortium: boolean;
  /** True if the team prefers turnkey software with minimal engineering overhead. */
  prefersTurnkeyApp: boolean;
  /** Optional monthly traffic growth percentage for 36-month break-even projections (default 0). */
  growthMonthlyPercent?: number;
  /** Optional override for target utilization (defaults to config: 0.7). */
  targetUtilization?: number;
  /** Optional override for scale-up delay in hours (defaults to config: 1). */
  scaleUpDelayHours?: number;
}

export interface RecommendationResult {
  serviceModel: ServiceModel;
  serviceReasons: string[];
  deploymentModel: DeploymentModel;
  deploymentReasons: string[];
  recommendedVmTier: VmTierId;
  vmTierReason: string;
  scores: {
    service: Record<ServiceModel, number>;
    deployment: Record<DeploymentModel, number>;
  };
}

export interface CostOptionBreakdown {
  id: CostOptionId;
  label: string;
  category: "cloud" | "on_prem";
  /** Compute, subscription, or amortized hardware + opex component (INR / 30 days). */
  compute: number;
  /** Storage cost component (INR / 30 days). */
  storage: number;
  /** Outbound transfer cost component (INR / 30 days). */
  transfer: number;
  /** Total monthly cost (compute + storage + transfer) in INR. */
  total: number;
  /** Effective instance or server-unit count driving the compute cost. */
  instanceSummary: string;
  /** Optional extra metadata (e.g., on-prem amortization vs opex breakdown). */
  note?: string;
  meta?: {
    hourlyRate?: number;
    capacityRps?: number;
    peakInstances?: number;
    avgRunningInstances?: number;
    instanceHours?: number;
    capexAmortizedMonthly?: number;
    opexMonthly?: number;
    units?: number;
  };
}

export interface CostComparisonResult {
  monthHours: number;
  storageGb: number;
  transferOutGb: number;
  options: CostOptionBreakdown[];
  cheapestOverall: CostOptionBreakdown;
  cheapestCloud: CostOptionBreakdown;
}

export interface ElasticityHourPoint {
  hour: number;
  label: string;
  rps: number;
  neededInstances: number;
  runningInstances: number;
  /** Safe capacity at targetUtilization (runningInstances * capacityRps * targetUtilization). */
  safeCapacityRps: number;
  /** Raw capacity (runningInstances * capacityRps). */
  rawCapacityRps: number;
  /** Hourly compute cost for running instances (INR). */
  hourlyCost: number;
  /** Hourly compute cost if fixed at 24h peak instances (INR). */
  fixedPeakHourlyCost: number;
  /** True when runningInstances < neededInstances due to scale-up delay. */
  slaBreach: boolean;
  /** Excess RPS above safe target-utilization capacity during a breach hour. */
  unservedRps: number;
  /** Actual raw utilization percentage (0..100+ if breaching raw capacity). */
  rawUtilizationPct: number;
  /** Unused raw capacity in RPS (max(0, rawCapacityRps - rps)). */
  overProvisionedRps: number;
}

export interface ElasticitySimulationResult {
  vmTier: VmTierId;
  hourlyRate: number;
  capacityRps: number;
  targetUtilization: number;
  minInstances: number;
  scaleUpDelayHours: number;
  peakRps: number;
  avgRps: number;
  peakInstances: number;
  minRunningInstances: number;
  avgRunningInstances: number;
  totalInstanceHours24h: number;
  totalInstanceHours30d: number;
  slaBreachHours: number;
  overProvisioningWastePct: number;
  fixedPeakWastePct: number;
  elasticCost24h: number;
  fixedPeakCost24h: number;
  elasticCost30d: number;
  fixedPeakCost30d: number;
  savingsVsFixedPeak24h: number;
  savingsVsFixedPeak30d: number;
  savingsVsFixedPeakPct: number;
  hours: ElasticityHourPoint[];
}

export interface BreakEvenMonthPoint {
  month: number;
  label: string;
  onPremMonthly: number;
  onPremCumulative: number;
  onDemandIaasCumulative: number;
  reservedIaasCumulative: number;
  paasCumulative: number;
  saasCumulative: number;
  bestCloudCumulative: number;
}

export interface BreakEvenResult {
  monthsHorizon: number;
  growthMonthlyPercent: number;
  onPremUnits: number;
  onPremUpfrontCapex: number;
  onPremMonthlyOpex: number;
  referenceCloudId: CloudOptionId;
  referenceCloudLabel: string;
  /** First month (1..36) where onPremCumulative <= bestCloudCumulative, or null if never within 36 months. */
  breakEvenMonth: number | null;
  summary: string;
  series: BreakEvenMonthPoint[];
}

export interface MixedFleetCandidate {
  reservedInstances: number;
  maxOnDemandInstances: number;
  reservedCostMonthly: number;
  onDemandCostMonthly: number;
  computeCostMonthly: number;
  totalCostMonthly: number;
  reservedSharePct: number;
}

export interface MixedFleetOptimizationResult {
  vmTier: VmTierId;
  optimalReservedInstances: number;
  peakInstances: number;
  maxOnDemandInstances: number;
  reservedCostMonthly: number;
  onDemandCostMonthly: number;
  computeCostMonthly: number;
  totalCostMonthly: number;
  allOnDemandTotalMonthly: number;
  allReservedTotalMonthly: number;
  savingsVsAllOnDemand: number;
  savingsVsAllOnDemandPct: number;
  savingsVsAllReserved: number;
  savingsVsAllReservedPct: number;
  reservedSharePct: number;
  candidates: MixedFleetCandidate[];
}

export interface EstimationResult {
  generatedAt: string;
  recommendation: RecommendationResult;
  costComparison: CostComparisonResult;
  elasticity: ElasticitySimulationResult;
  breakEven: BreakEvenResult;
  mixedFleet: MixedFleetOptimizationResult;
}

export interface SavedScenario {
  id: string;
  title: string;
  input: ScenarioInput;
  result: EstimationResult;
  createdAt: string;
}
