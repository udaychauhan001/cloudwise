import { CLOUDWISE_CONFIG, type VmTierId } from "@/config/cloudwise.config";
import type {
  BreakEvenMonthPoint,
  BreakEvenResult,
  CloudOptionId,
  CostComparisonResult,
  CostOptionBreakdown,
  DeploymentModel,
  ElasticityHourPoint,
  ElasticitySimulationResult,
  EstimationResult,
  MixedFleetCandidate,
  MixedFleetOptimizationResult,
  RecommendationResult,
  ScenarioInput,
  ServiceModel,
} from "@/lib/types";

const HOURS_PER_DAY = 24;
const DAYS_PER_MONTH = CLOUDWISE_CONFIG.billing.monthHours / HOURS_PER_DAY;
const FLOAT_EPSILON = 1e-9;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clampNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Normalizes an incoming hourly RPS array to exactly 24 non-negative numbers.
 */
export function normalizeHourlyRps(hourlyRps: number[]): number[] {
  if (!Array.isArray(hourlyRps) || hourlyRps.length === 0) {
    return Array.from({ length: HOURS_PER_DAY }, () => 0);
  }
  return Array.from({ length: HOURS_PER_DAY }, (_, hour) => {
    const raw = hourlyRps[hour % hourlyRps.length];
    return clampNonNegative(Number(raw));
  });
}

/**
 * Calculates required instances for a given RPS, per-instance capacity, and target utilization:
 * needed = max(minInstances, ceil(rps / (capacity * targetUtilization)))
 */
export function calculateNeededInstances(
  rps: number,
  capacityRps: number,
  targetUtilization: number = CLOUDWISE_CONFIG.autoscaling.targetUtilization,
  minInstances: number = CLOUDWISE_CONFIG.autoscaling.minInstances
): number {
  const safeRps = clampNonNegative(rps);
  const safeCapacity = Math.max(capacityRps, FLOAT_EPSILON);
  const safeUtil = Math.min(1, Math.max(0.05, targetUtilization));

  if (safeRps === 0) {
    return minInstances;
  }

  const rawNeeded = safeRps / (safeCapacity * safeUtil);
  return Math.max(minInstances, Math.ceil(rawNeeded - FLOAT_EPSILON));
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function simulateSeries(params: {
  hourlyRps: number[];
  capacityRps: number;
  hourlyRate: number;
  targetUtilization: number;
  minInstances: number;
  scaleUpDelayHours: number;
}): {
  hours: ElasticityHourPoint[];
  peakRps: number;
  avgRps: number;
  peakInstances: number;
  minRunningInstances: number;
  avgRunningInstances: number;
  totalInstanceHours24h: number;
  slaBreachHours: number;
  overProvisioningWastePct: number;
  fixedPeakWastePct: number;
  elasticCost24h: number;
  fixedPeakCost24h: number;
} {
  const normalizedRps = normalizeHourlyRps(params.hourlyRps);
  const delay = Math.max(0, Math.floor(params.scaleUpDelayHours));

  const neededByHour = normalizedRps.map((rps) =>
    calculateNeededInstances(
      rps,
      params.capacityRps,
      params.targetUtilization,
      params.minInstances
    )
  );

  const peakRps = Math.max(...normalizedRps);
  const avgRps =
    normalizedRps.reduce((sum, rps) => sum + rps, 0) / HOURS_PER_DAY;
  const peakInstances = Math.max(...neededByHour);
  const fixedPeakHourlyCost = peakInstances * params.hourlyRate;

  // Track scheduled scale-ups triggered by prior demand spikes.
  const pendingScaleUps: Array<{ effectiveHour: number; target: number }> = [];
  let running = neededByHour[0];

  const hours: ElasticityHourPoint[] = [];
  let slaBreachHours = 0;
  let totalInstanceHours24h = 0;
  let totalRawCapacity = 0;
  let totalServedRps = 0;
  let fixedTotalRawCapacity = 0;
  let fixedTotalServedRps = 0;
  let minRunningInstances = running;

  for (let hour = 0; hour < HOURS_PER_DAY; hour++) {
    const rps = normalizedRps[hour];
    const needed = neededByHour[hour];

    if (hour > 0) {
      if (delay === 0) {
        running = needed;
        pendingScaleUps.length = 0;
      } else {
        // Apply any scale-ups whose delay window has completed.
        let dueTarget = 0;
        for (let i = pendingScaleUps.length - 1; i >= 0; i--) {
          if (pendingScaleUps[i].effectiveHour <= hour) {
            dueTarget = Math.max(dueTarget, pendingScaleUps[i].target);
            pendingScaleUps.splice(i, 1);
          }
        }

        if (needed < running) {
          // Demand dropped: scale down immediately and discard superseded scale-ups.
          running = needed;
          pendingScaleUps.length = 0;
        } else {
          if (dueTarget > running) {
            running = Math.min(needed, dueTarget);
          }

          if (needed > running) {
            const maxPendingTarget = pendingScaleUps.reduce(
              (max, entry) => Math.max(max, entry.target),
              running
            );
            if (needed > maxPendingTarget) {
              pendingScaleUps.push({
                effectiveHour: hour + delay,
                target: needed,
              });
            }
          }
        }
      }
    }

    const safeCapacityRps = running * params.capacityRps * params.targetUtilization;
    const rawCapacityRps = running * params.capacityRps;
    const hourlyCost = running * params.hourlyRate;
    const slaBreach = running < needed;
    const unservedRps = slaBreach ? Math.max(0, rps - safeCapacityRps) : 0;
    const rawUtilizationPct =
      rawCapacityRps > 0 ? (rps / rawCapacityRps) * 100 : 0;
    const overProvisionedRps = Math.max(0, rawCapacityRps - rps);

    if (slaBreach) slaBreachHours++;
    minRunningInstances = Math.min(minRunningInstances, running);
    totalInstanceHours24h += running;
    totalRawCapacity += rawCapacityRps;
    totalServedRps += Math.min(rps, rawCapacityRps);

    const fixedRawCap = peakInstances * params.capacityRps;
    fixedTotalRawCapacity += fixedRawCap;
    fixedTotalServedRps += Math.min(rps, fixedRawCap);

    hours.push({
      hour,
      label: formatHourLabel(hour),
      rps: round2(rps),
      neededInstances: needed,
      runningInstances: running,
      safeCapacityRps: round2(safeCapacityRps),
      rawCapacityRps: round2(rawCapacityRps),
      hourlyCost: round2(hourlyCost),
      fixedPeakHourlyCost: round2(fixedPeakHourlyCost),
      slaBreach,
      unservedRps: round2(unservedRps),
      rawUtilizationPct: round2(rawUtilizationPct),
      overProvisionedRps: round2(overProvisionedRps),
    });
  }

  const elasticCost24h = totalInstanceHours24h * params.hourlyRate;
  const fixedPeakCost24h = peakInstances * HOURS_PER_DAY * params.hourlyRate;
  const overProvisioningWastePct =
    totalRawCapacity > 0
      ? ((totalRawCapacity - totalServedRps) / totalRawCapacity) * 100
      : 0;
  const fixedPeakWastePct =
    fixedTotalRawCapacity > 0
      ? ((fixedTotalRawCapacity - fixedTotalServedRps) / fixedTotalRawCapacity) *
        100
      : 0;

  return {
    hours,
    peakRps: round2(peakRps),
    avgRps: round2(avgRps),
    peakInstances,
    minRunningInstances,
    avgRunningInstances: round2(totalInstanceHours24h / HOURS_PER_DAY),
    totalInstanceHours24h,
    slaBreachHours,
    overProvisioningWastePct: round2(overProvisioningWastePct),
    fixedPeakWastePct: round2(fixedPeakWastePct),
    elasticCost24h: round2(elasticCost24h),
    fixedPeakCost24h: round2(fixedPeakCost24h),
  };
}

/**
 * 24-hour elasticity simulator for the selected VM tier.
 */
export function simulateElasticity(
  input: Pick<
    ScenarioInput,
    "vmTier" | "hourlyRps" | "targetUtilization" | "scaleUpDelayHours"
  >
): ElasticitySimulationResult {
  const vm = CLOUDWISE_CONFIG.iaas.vms[input.vmTier];
  const targetUtilization =
    input.targetUtilization ?? CLOUDWISE_CONFIG.autoscaling.targetUtilization;
  const minInstances = CLOUDWISE_CONFIG.autoscaling.minInstances;
  const scaleUpDelayHours =
    input.scaleUpDelayHours ?? CLOUDWISE_CONFIG.autoscaling.scaleUpDelayHours;

  const sim = simulateSeries({
    hourlyRps: input.hourlyRps,
    capacityRps: vm.capacityRps,
    hourlyRate: vm.hourlyRate,
    targetUtilization,
    minInstances,
    scaleUpDelayHours,
  });

  const elasticCost30d = round2(sim.elasticCost24h * DAYS_PER_MONTH);
  const fixedPeakCost30d = round2(sim.fixedPeakCost24h * DAYS_PER_MONTH);
  const savingsVsFixedPeak24h = round2(sim.fixedPeakCost24h - sim.elasticCost24h);
  const savingsVsFixedPeak30d = round2(fixedPeakCost30d - elasticCost30d);
  const savingsVsFixedPeakPct =
    sim.fixedPeakCost24h > 0
      ? round2(
          ((sim.fixedPeakCost24h - sim.elasticCost24h) / sim.fixedPeakCost24h) *
            100
        )
      : 0;

  return {
    vmTier: input.vmTier,
    hourlyRate: vm.hourlyRate,
    capacityRps: vm.capacityRps,
    targetUtilization,
    minInstances,
    scaleUpDelayHours,
    peakRps: sim.peakRps,
    avgRps: sim.avgRps,
    peakInstances: sim.peakInstances,
    minRunningInstances: sim.minRunningInstances,
    avgRunningInstances: sim.avgRunningInstances,
    totalInstanceHours24h: sim.totalInstanceHours24h,
    totalInstanceHours30d: sim.totalInstanceHours24h * DAYS_PER_MONTH,
    slaBreachHours: sim.slaBreachHours,
    overProvisioningWastePct: sim.overProvisioningWastePct,
    fixedPeakWastePct: sim.fixedPeakWastePct,
    elasticCost24h: sim.elasticCost24h,
    fixedPeakCost24h: sim.fixedPeakCost24h,
    elasticCost30d,
    fixedPeakCost30d,
    savingsVsFixedPeak24h,
    savingsVsFixedPeak30d,
    savingsVsFixedPeakPct,
    hours: sim.hours,
  };
}

/**
 * 30-day (720h) cost comparison across On-Demand IaaS, Reserved IaaS, PaaS, SaaS, and On-Premise
 * with compute, storage, and outbound transfer separated.
 */
export function compareMonthlyCosts(
  input: ScenarioInput,
  precomputedElasticity?: ElasticitySimulationResult
): CostComparisonResult {
  const { billing, iaas, paas, saas, onPrem, autoscaling } = CLOUDWISE_CONFIG;
  const vm = iaas.vms[input.vmTier];
  const targetUtilization =
    input.targetUtilization ?? autoscaling.targetUtilization;
  const scaleUpDelayHours =
    input.scaleUpDelayHours ?? autoscaling.scaleUpDelayHours;

  const elasticity = precomputedElasticity ?? simulateElasticity(input);

  const storageGb = clampNonNegative(input.storageGb);
  const transferOutGb = clampNonNegative(input.transferOutGb);
  const users = clampNonNegative(input.users);

  const cloudStorageCost = round2(storageGb * billing.storagePerGbMonth);
  const cloudTransferCost = round2(transferOutGb * billing.transferOutPerGb);

  // 1. On-Demand IaaS (elastic 24h profile repeated across 30 days)
  const onDemandCompute = round2(elasticity.elasticCost30d);
  const onDemandIaas: CostOptionBreakdown = {
    id: "on_demand_iaas",
    label: `On-Demand IaaS (${vm.label})`,
    category: "cloud",
    compute: onDemandCompute,
    storage: cloudStorageCost,
    transfer: cloudTransferCost,
    total: round2(onDemandCompute + cloudStorageCost + cloudTransferCost),
    instanceSummary: `${elasticity.minRunningInstances}–${elasticity.peakInstances} × ${vm.label} (avg ${elasticity.avgRunningInstances})`,
    note: `Auto-scaled over ${billing.monthHours}h with ${scaleUpDelayHours}h scale-up delay`,
    meta: {
      hourlyRate: vm.hourlyRate,
      capacityRps: vm.capacityRps,
      peakInstances: elasticity.peakInstances,
      avgRunningInstances: elasticity.avgRunningInstances,
      instanceHours: elasticity.totalInstanceHours30d,
    },
  };

  // 2. Reserved IaaS (0.6x on-demand rate committed for 720h covering peak instances)
  const reservedHours = iaas.reserved.commitmentHours;
  const reservedRate = vm.hourlyRate * iaas.reserved.discountMultiplier;
  const reservedCompute = round2(
    elasticity.peakInstances * reservedHours * reservedRate
  );
  const reservedIaas: CostOptionBreakdown = {
    id: "reserved_iaas",
    label: `Reserved IaaS (${vm.label})`,
    category: "cloud",
    compute: reservedCompute,
    storage: cloudStorageCost,
    transfer: cloudTransferCost,
    total: round2(reservedCompute + cloudStorageCost + cloudTransferCost),
    instanceSummary: `${elasticity.peakInstances} × ${vm.label} (720h reserved @ ₹${round2(reservedRate)}/hr)`,
    note: `${Math.round(iaas.reserved.discountMultiplier * 100)}% of on-demand rate committed for ${reservedHours}h`,
    meta: {
      hourlyRate: round2(reservedRate),
      capacityRps: vm.capacityRps,
      peakInstances: elasticity.peakInstances,
      avgRunningInstances: elasticity.peakInstances,
      instanceHours: elasticity.peakInstances * reservedHours,
    },
  };

  // 3. PaaS (elastic auto-scaled at ₹6/hr, 150 req/s per unit)
  const paasSim = simulateSeries({
    hourlyRps: input.hourlyRps,
    capacityRps: paas.capacityRps,
    hourlyRate: paas.hourlyRate,
    targetUtilization,
    minInstances: autoscaling.minInstances,
    scaleUpDelayHours,
  });
  const paasCompute = round2(paasSim.elasticCost24h * DAYS_PER_MONTH);
  const paasOption: CostOptionBreakdown = {
    id: "paas",
    label: "PaaS (Managed)",
    category: "cloud",
    compute: paasCompute,
    storage: cloudStorageCost,
    transfer: cloudTransferCost,
    total: round2(paasCompute + cloudStorageCost + cloudTransferCost),
    instanceSummary: `${paasSim.minRunningInstances}–${paasSim.peakInstances} × PaaS units (avg ${paasSim.avgRunningInstances})`,
    note: `Managed runtime @ ₹${paas.hourlyRate}/hr, ${paas.capacityRps} req/s per unit`,
    meta: {
      hourlyRate: paas.hourlyRate,
      capacityRps: paas.capacityRps,
      peakInstances: paasSim.peakInstances,
      avgRunningInstances: paasSim.avgRunningInstances,
      instanceHours: paasSim.totalInstanceHours24h * DAYS_PER_MONTH,
    },
  };

  // 4. SaaS (₹150/user/mo; storage and transfer bundled into subscription)
  const saasCompute = round2(users * saas.perUserPerMonth);
  const saasOption: CostOptionBreakdown = {
    id: "saas",
    label: "SaaS (Per-User)",
    category: "cloud",
    compute: saasCompute,
    storage: 0,
    transfer: 0,
    total: saasCompute,
    instanceSummary: `${Math.round(users)} users @ ₹${saas.perUserPerMonth}/user/mo`,
    note: "Turnkey subscription — storage and egress bundled",
  };

  // 5. On-Premise (₹2,40,000 amortized over 36 mo + ₹3,000/mo opex per 400 req/s unit)
  const onPremUnits = calculateNeededInstances(
    elasticity.peakRps,
    onPrem.capacityRps,
    targetUtilization,
    autoscaling.minInstances
  );
  const capexAmortizedMonthly = round2(
    (onPrem.capexTotal / onPrem.amortizationMonths) * onPremUnits
  );
  const opexMonthly = round2(onPrem.monthlyOpex * onPremUnits);
  const onPremCompute = round2(capexAmortizedMonthly + opexMonthly);
  const onPremOption: CostOptionBreakdown = {
    id: "on_prem",
    label: "On-Premise",
    category: "on_prem",
    compute: onPremCompute,
    storage: 0,
    transfer: 0,
    total: onPremCompute,
    instanceSummary: `${onPremUnits} × server (${onPrem.capacityRps} req/s each)`,
    note: `₹${capexAmortizedMonthly.toLocaleString("en-IN")} amortized CapEx + ₹${opexMonthly.toLocaleString("en-IN")} OpEx/mo`,
    meta: {
      capacityRps: onPrem.capacityRps,
      units: onPremUnits,
      capexAmortizedMonthly,
      opexMonthly,
    },
  };

  const options = [
    onDemandIaas,
    reservedIaas,
    paasOption,
    saasOption,
    onPremOption,
  ];
  const cloudOptions = options.filter((o) => o.category === "cloud");

  const cheapestOverall = options.reduce((best, curr) =>
    curr.total < best.total ? curr : best
  );
  const cheapestCloud = cloudOptions.reduce((best, curr) =>
    curr.total < best.total ? curr : best
  );

  return {
    monthHours: billing.monthHours,
    storageGb,
    transferOutGb,
    options,
    cheapestOverall,
    cheapestCloud,
  };
}

function suggestVmTier(peakRps: number, targetUtilization: number): {
  tier: VmTierId;
  reason: string;
} {
  const safeUtil = Math.min(1, Math.max(0.05, targetUtilization));
  const smallEffective = CLOUDWISE_CONFIG.iaas.vms.small.capacityRps * safeUtil;
  const mediumEffective = CLOUDWISE_CONFIG.iaas.vms.medium.capacityRps * safeUtil;

  if (peakRps <= smallEffective) {
    return {
      tier: "small",
      reason: `Peak load (${round2(peakRps)} req/s) fits comfortably within 1 VM Small safe capacity (${round2(smallEffective)} req/s at ${Math.round(safeUtil * 100)}% target utilization).`,
    };
  }
  if (peakRps <= mediumEffective * 2) {
    return {
      tier: "medium",
      reason: `Peak load (${round2(peakRps)} req/s) balances horizontal scaling and hourly cost best on VM Medium (₹${CLOUDWISE_CONFIG.iaas.vms.medium.hourlyRate}/hr, ${round2(mediumEffective)} safe req/s each).`,
    };
  }
  return {
    tier: "large",
    reason: `High peak load (${round2(peakRps)} req/s) benefits from fewer VM Large nodes (${round2(CLOUDWISE_CONFIG.iaas.vms.large.capacityRps * safeUtil)} safe req/s each), reducing orchestration overhead.`,
  };
}

/**
 * Recommends a Service Model (IaaS / PaaS / SaaS) and Deployment Model
 * (Public / Private / Hybrid / Community) with concrete, input-based reasons.
 */
export function recommendArchitecture(
  input: ScenarioInput,
  costComparison: CostComparisonResult,
  elasticity: ElasticitySimulationResult
): RecommendationResult {
  const serviceScores: Record<ServiceModel, number> = {
    IaaS: 0,
    PaaS: 0,
    SaaS: 0,
  };
  const serviceReasonsMap: Record<ServiceModel, string[]> = {
    IaaS: [],
    PaaS: [],
    SaaS: [],
  };

  const peakToAvgRatio =
    elasticity.avgRps > 0 ? elasticity.peakRps / elasticity.avgRps : 1;

  // Turnkey vs OS control
  if (input.prefersTurnkeyApp) {
    serviceScores.SaaS += 4;
    serviceReasonsMap.SaaS.push(
      "You indicated a preference for turnkey software with minimal engineering overhead."
    );
  } else {
    serviceScores.PaaS += 2;
    serviceScores.IaaS += 1;
  }

  if (input.osControlRequired) {
    serviceScores.IaaS += 5;
    serviceReasonsMap.IaaS.push(
      "Custom OS, kernel, or network-level control requires IaaS virtual machines."
    );
  } else {
    serviceScores.PaaS += 2;
    serviceReasonsMap.PaaS.push(
      "No OS-level control is required, so a managed runtime eliminates patching and VM upkeep."
    );
  }

  // Team ops expertise
  if (input.teamOpsExpertise === "low") {
    serviceScores.SaaS += 3;
    serviceScores.PaaS += 2;
    serviceReasonsMap.SaaS.push(
      "Low operations expertise favors zero-maintenance SaaS subscriptions."
    );
    serviceReasonsMap.PaaS.push(
      "Low operations expertise suits PaaS over manually administering IaaS instances."
    );
  } else if (input.teamOpsExpertise === "medium") {
    serviceScores.PaaS += 3;
    serviceScores.IaaS += 1;
    serviceReasonsMap.PaaS.push(
      "Medium operations expertise aligns well with PaaS productivity and managed scaling."
    );
  } else {
    serviceScores.IaaS += 3;
    serviceReasonsMap.IaaS.push(
      "High operations expertise lets your team capture IaaS flexibility and reserved-instance savings."
    );
  }

  // Workload shape
  if (input.workloadProfile === "spiky" || input.workloadProfile === "seasonal") {
    serviceScores.PaaS += 2;
    serviceReasonsMap.PaaS.push(
      `${input.workloadProfile === "spiky" ? "Spiky" : "Seasonal"} traffic (peak ${elasticity.peakRps} req/s vs avg ${elasticity.avgRps} req/s, ${round2(peakToAvgRatio)}x) favors elastic PaaS scaling.`
    );
    if (elasticity.slaBreachHours > 0) {
      serviceReasonsMap.PaaS.push(
        `Your IaaS VM simulation shows ${elasticity.slaBreachHours} SLA breach hour(s) under the ${elasticity.scaleUpDelayHours}h scale-up delay.`
      );
    }
  } else {
    serviceScores.IaaS += 2;
    serviceReasonsMap.IaaS.push(
      `Steady traffic (avg ${elasticity.avgRps} req/s) lets IaaS leverage Reserved Instance discounts (40% off for 720h).`
    );
  }

  // Legacy & compliance nudge
  if (input.hasLegacySystems) {
    serviceScores.IaaS += 2;
    serviceReasonsMap.IaaS.push(
      "Legacy system integration is typically simpler on customizable IaaS hosts."
    );
  }
  if (input.complianceLevel === "strict") {
    serviceScores.IaaS += 2;
    serviceReasonsMap.IaaS.push(
      "Strict compliance benefits from full network, encryption, and host-level control in IaaS."
    );
  }

  // Cost signal from the 30-day comparison
  const byId = new Map(costComparison.options.map((o) => [o.id, o]));
  const cheapestCloudId = costComparison.cheapestCloud.id;
  const iaasBest = Math.min(
    byId.get("on_demand_iaas")?.total ?? Infinity,
    byId.get("reserved_iaas")?.total ?? Infinity
  );
  const paasTotal = byId.get("paas")?.total ?? Infinity;
  const saasTotal = byId.get("saas")?.total ?? Infinity;

  if (cheapestCloudId === "saas") {
    serviceScores.SaaS += 2;
    serviceReasonsMap.SaaS.push(
      `SaaS is the lowest-cost cloud option at ₹${saasTotal.toLocaleString("en-IN")}/mo for ${Math.round(input.users)} users.`
    );
  } else if (cheapestCloudId === "paas") {
    serviceScores.PaaS += 2;
    serviceReasonsMap.PaaS.push(
      `PaaS is the lowest-cost cloud option at ₹${paasTotal.toLocaleString("en-IN")}/mo (compute + storage + transfer).`
    );
  } else {
    serviceScores.IaaS += 2;
    serviceReasonsMap.IaaS.push(
      `IaaS is the lowest-cost cloud option at ₹${iaasBest.toLocaleString("en-IN")}/mo (${costComparison.cheapestCloud.label}).`
    );
  }

  // Pick winning service model
  const serviceOrder: ServiceModel[] = ["IaaS", "PaaS", "SaaS"];
  const serviceModel = serviceOrder.reduce((best, model) =>
    serviceScores[model] > serviceScores[best] ? model : best
  );

  // Deployment model scoring
  const deploymentScores: Record<DeploymentModel, number> = {
    Public: 0,
    Private: 0,
    Hybrid: 0,
    Community: 0,
  };
  const deploymentReasonsMap: Record<DeploymentModel, string[]> = {
    Public: [],
    Private: [],
    Hybrid: [],
    Community: [],
  };

  if (input.isSharedConsortium) {
    deploymentScores.Community += 6;
    deploymentReasonsMap.Community.push(
      "Shared consortium requirement directly matches a Community Cloud operated for common governance and policies."
    );
  }

  if (input.hasLegacySystems) {
    deploymentScores.Hybrid += 5;
    deploymentReasonsMap.Hybrid.push(
      "Existing legacy/on-premises systems call for a Hybrid bridge between local infrastructure and elastic cloud capacity."
    );
  }

  if (input.complianceLevel === "strict") {
    deploymentScores.Private += 5;
    deploymentReasonsMap.Private.push(
      "Strict compliance mandates dedicated single-tenant isolation and tighter residency controls."
    );
    if (input.workloadProfile === "spiky" || input.workloadProfile === "seasonal") {
      deploymentScores.Hybrid += 4;
      deploymentReasonsMap.Hybrid.push(
        `Keeping regulated data private while bursting ${input.workloadProfile} peak load (${elasticity.peakRps} req/s) to public cloud balances compliance and cost.`
      );
    }
  } else if (input.complianceLevel === "regulated") {
    deploymentScores.Hybrid += 3;
    deploymentScores.Private += 2;
    deploymentReasonsMap.Hybrid.push(
      "Regulated compliance pairs well with Hybrid deployment: sensitive tiers stay isolated while stateless frontends scale in the public cloud."
    );
    deploymentReasonsMap.Private.push(
      "Regulated workloads gain predictable audit boundaries inside a Private environment."
    );
  } else {
    deploymentScores.Public += 4;
    deploymentReasonsMap.Public.push(
      "Standard compliance allows Public Cloud deployment for lowest CapEx and maximum pay-as-you-go flexibility."
    );
  }

  if (
    (input.workloadProfile === "spiky" || input.workloadProfile === "seasonal") &&
    input.complianceLevel !== "strict" &&
    !input.isSharedConsortium
  ) {
    deploymentScores.Public += 3;
    deploymentReasonsMap.Public.push(
      `Elastic Public Cloud absorbs ${input.workloadProfile} bursts (peak ${elasticity.peakRps} req/s) without paying for idle peak hardware.`
    );
  }

  if (input.workloadProfile === "steady" && input.complianceLevel === "strict") {
    deploymentScores.Private += 2;
    deploymentReasonsMap.Private.push(
      `Steady demand (avg ${elasticity.avgRps} req/s) makes dedicated Private capacity highly predictable and well-utilized.`
    );
  }

  // Fallback reason if on-prem beats cloud financially
  if (costComparison.cheapestOverall.id === "on_prem") {
    deploymentScores.Private += 1;
    deploymentReasonsMap.Private.push(
      `On-Premise is cheapest on a 30-day amortized basis (₹${costComparison.cheapestOverall.total.toLocaleString("en-IN")}/mo), supporting dedicated Private ownership.`
    );
  }

  const deploymentOrder: DeploymentModel[] = [
    "Public",
    "Private",
    "Hybrid",
    "Community",
  ];
  const deploymentModel = deploymentOrder.reduce((best, model) =>
    deploymentScores[model] > deploymentScores[best] ? model : best
  );

  // Ensure each returned model always has at least one clear reason.
  const serviceReasons =
    serviceReasonsMap[serviceModel].length > 0
      ? serviceReasonsMap[serviceModel]
      : [`${serviceModel} scored highest based on your workload profile and cost mix.`];
  const deploymentReasons =
    deploymentReasonsMap[deploymentModel].length > 0
      ? deploymentReasonsMap[deploymentModel]
      : [`${deploymentModel} cloud scored highest for your compliance and traffic profile.`];

  const vmSuggestion = suggestVmTier(
    elasticity.peakRps,
    elasticity.targetUtilization
  );

  return {
    serviceModel,
    serviceReasons,
    deploymentModel,
    deploymentReasons,
    recommendedVmTier: vmSuggestion.tier,
    vmTierReason: vmSuggestion.reason,
    scores: {
      service: serviceScores,
      deployment: deploymentScores,
    },
  };
}

/**
 * Bonus helper: 36-month cumulative TCO / break-even series comparing
 * On-Premise (upfront CapEx + monthly OpEx) against each cloud model.
 */
export function buildBreakEvenSeries(
  input: ScenarioInput,
  costComparison: CostComparisonResult
): BreakEvenResult {
  const { onPrem } = CLOUDWISE_CONFIG;
  const horizon = onPrem.amortizationMonths;
  const growthPct = clampNonNegative(input.growthMonthlyPercent ?? 0);
  const growthRate = growthPct / 100;

  const byId = new Map(costComparison.options.map((o) => [o.id, o]));
  const onPremOption = byId.get("on_prem")!;
  const onPremUnits = onPremOption.meta?.units ?? 1;

  const onPremUpfrontCapex = round2(onPrem.capexTotal * onPremUnits);
  const onPremMonthlyOpex = round2(onPrem.monthlyOpex * onPremUnits);

  const onDemandMonthlyBase = byId.get("on_demand_iaas")?.total ?? 0;
  const reservedMonthlyBase = byId.get("reserved_iaas")?.total ?? 0;
  const paasMonthlyBase = byId.get("paas")?.total ?? 0;
  const saasMonthlyBase = byId.get("saas")?.total ?? 0;

  const refCloud = costComparison.cheapestCloud;
  const refCloudId = refCloud.id as CloudOptionId;

  let onPremCumulative = onPremUpfrontCapex;
  let onDemandIaasCumulative = 0;
  let reservedIaasCumulative = 0;
  let paasCumulative = 0;
  let saasCumulative = 0;
  let bestCloudCumulative = 0;
  let breakEvenMonth: number | null = null;

  const series: BreakEvenMonthPoint[] = [];

  for (let month = 1; month <= horizon; month++) {
    const scaleFactor = Math.pow(1 + growthRate, month - 1);
    onPremCumulative += onPremMonthlyOpex;
    onDemandIaasCumulative += onDemandMonthlyBase * scaleFactor;
    reservedIaasCumulative += reservedMonthlyBase * scaleFactor;
    paasCumulative += paasMonthlyBase * scaleFactor;
    saasCumulative += saasMonthlyBase * scaleFactor;
    bestCloudCumulative += refCloud.total * scaleFactor;

    if (breakEvenMonth === null && onPremCumulative <= bestCloudCumulative) {
      breakEvenMonth = month;
    }

    series.push({
      month,
      label: `M${month}`,
      onPremMonthly: onPremMonthlyOpex,
      onPremCumulative: round2(onPremCumulative),
      onDemandIaasCumulative: round2(onDemandIaasCumulative),
      reservedIaasCumulative: round2(reservedIaasCumulative),
      paasCumulative: round2(paasCumulative),
      saasCumulative: round2(saasCumulative),
      bestCloudCumulative: round2(bestCloudCumulative),
    });
  }

  const summary =
    breakEvenMonth !== null
      ? `On-Premise (${onPremUnits} unit${onPremUnits > 1 ? "s" : ""}) breaks even with ${refCloud.label} in month ${breakEvenMonth} of ${horizon}.`
      : `${refCloud.label} remains less expensive than On-Premise (${onPremUnits} unit${onPremUnits > 1 ? "s" : ""}) across the full ${horizon}-month horizon.`;

  return {
    monthsHorizon: horizon,
    growthMonthlyPercent: growthPct,
    onPremUnits,
    onPremUpfrontCapex,
    onPremMonthlyOpex,
    referenceCloudId: refCloudId,
    referenceCloudLabel: refCloud.label,
    breakEvenMonth,
    summary,
    series,
  };
}

/**
 * Bonus helper: finds the optimal mix of Reserved (720h @ 0.6x) + On-Demand instances
 * to minimize 30-day IaaS cost for the simulated 24-hour elasticity profile.
 */
export function optimizeMixedFleet(
  input: ScenarioInput,
  elasticity: ElasticitySimulationResult,
  costComparison: CostComparisonResult
): MixedFleetOptimizationResult {
  const vm = CLOUDWISE_CONFIG.iaas.vms[input.vmTier];
  const { monthHours } = CLOUDWISE_CONFIG.billing;
  const reservedRate =
    vm.hourlyRate * CLOUDWISE_CONFIG.iaas.reserved.discountMultiplier;
  const storageCost = round2(
    clampNonNegative(input.storageGb) *
      CLOUDWISE_CONFIG.billing.storagePerGbMonth
  );
  const transferCost = round2(
    clampNonNegative(input.transferOutGb) *
      CLOUDWISE_CONFIG.billing.transferOutPerGb
  );

  const candidates: MixedFleetCandidate[] = [];
  let best: MixedFleetCandidate | null = null;

  for (let r = 0; r <= elasticity.peakInstances; r++) {
    const reservedCostMonthly = round2(r * monthHours * reservedRate);
    let onDemandHours24h = 0;
    let maxOnDemandInstances = 0;

    for (const point of elasticity.hours) {
      const burst = Math.max(0, point.runningInstances - r);
      onDemandHours24h += burst;
      maxOnDemandInstances = Math.max(maxOnDemandInstances, burst);
    }

    const onDemandCostMonthly = round2(
      onDemandHours24h * DAYS_PER_MONTH * vm.hourlyRate
    );
    const computeCostMonthly = round2(
      reservedCostMonthly + onDemandCostMonthly
    );
    const totalCostMonthly = round2(
      computeCostMonthly + storageCost + transferCost
    );
    const reservedSharePct =
      elasticity.totalInstanceHours30d > 0
        ? round2(
            (Math.min(
              r * monthHours,
              elasticity.hours.reduce(
                (sum, p) => sum + Math.min(r, p.runningInstances),
                0
              ) * DAYS_PER_MONTH
            ) /
              elasticity.totalInstanceHours30d) *
              100
          )
        : 0;

    const candidate: MixedFleetCandidate = {
      reservedInstances: r,
      maxOnDemandInstances,
      reservedCostMonthly,
      onDemandCostMonthly,
      computeCostMonthly,
      totalCostMonthly,
      reservedSharePct,
    };
    candidates.push(candidate);

    if (!best || candidate.totalCostMonthly < best.totalCostMonthly) {
      best = candidate;
    }
  }

  const optimal = best ?? candidates[0];
  const byId = new Map(costComparison.options.map((o) => [o.id, o]));
  const allOnDemandTotalMonthly = byId.get("on_demand_iaas")?.total ?? 0;
  const allReservedTotalMonthly = byId.get("reserved_iaas")?.total ?? 0;

  const savingsVsAllOnDemand = round2(
    allOnDemandTotalMonthly - optimal.totalCostMonthly
  );
  const savingsVsAllOnDemandPct =
    allOnDemandTotalMonthly > 0
      ? round2((savingsVsAllOnDemand / allOnDemandTotalMonthly) * 100)
      : 0;
  const savingsVsAllReserved = round2(
    allReservedTotalMonthly - optimal.totalCostMonthly
  );
  const savingsVsAllReservedPct =
    allReservedTotalMonthly > 0
      ? round2((savingsVsAllReserved / allReservedTotalMonthly) * 100)
      : 0;

  return {
    vmTier: input.vmTier,
    optimalReservedInstances: optimal.reservedInstances,
    peakInstances: elasticity.peakInstances,
    maxOnDemandInstances: optimal.maxOnDemandInstances,
    reservedCostMonthly: optimal.reservedCostMonthly,
    onDemandCostMonthly: optimal.onDemandCostMonthly,
    computeCostMonthly: optimal.computeCostMonthly,
    totalCostMonthly: optimal.totalCostMonthly,
    allOnDemandTotalMonthly,
    allReservedTotalMonthly,
    savingsVsAllOnDemand,
    savingsVsAllOnDemandPct,
    savingsVsAllReserved,
    savingsVsAllReservedPct,
    reservedSharePct: optimal.reservedSharePct,
    candidates,
  };
}

/**
 * Full end-to-end CloudWise estimation pipeline (pure and deterministic when generatedAt is supplied).
 */
export function runEstimation(
  input: ScenarioInput,
  generatedAt?: string
): EstimationResult {
  const elasticity = simulateElasticity(input);
  const costComparison = compareMonthlyCosts(input, elasticity);
  const recommendation = recommendArchitecture(
    input,
    costComparison,
    elasticity
  );
  const breakEven = buildBreakEvenSeries(input, costComparison);
  const mixedFleet = optimizeMixedFleet(input, elasticity, costComparison);

  return {
    generatedAt: generatedAt ?? "",
    recommendation,
    costComparison,
    elasticity,
    breakEven,
    mixedFleet,
  };
}
