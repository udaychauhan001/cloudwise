import Link from "next/link";
import { CLOUDWISE_CONFIG } from "@/config/cloudwise.config";
import { formatINR } from "@/lib/format";

const SERVICE_RULES = [
  {
    model: "SaaS",
    color: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
    rules: [
      "+4 points if you prefer turnkey software with minimal engineering overhead.",
      "+3 points if team ops expertise is Low.",
      "+2 points if SaaS is the lowest-cost cloud option for the given active users.",
    ],
  },
  {
    model: "PaaS",
    color: "border-indigo-200 bg-indigo-50/70 text-indigo-900",
    rules: [
      "+2 points if turnkey software is NOT required (custom application).",
      "+2 points if OS-level control is NOT required.",
      "+3 points for Medium ops expertise; +2 points for Low ops expertise.",
      "+2 points for Spiky or Seasonal traffic profiles.",
      "+2 points if PaaS is the lowest-cost cloud option.",
    ],
  },
  {
    model: "IaaS",
    color: "border-blue-200 bg-blue-50/70 text-blue-900",
    rules: [
      "+5 points if OS-level control (custom kernel/root/networking) is required.",
      "+3 points for High ops expertise; +1 point for Medium ops expertise.",
      "+2 points for Steady traffic (favors Reserved Instance discounts).",
      "+2 points if legacy / on-campus system integration is required.",
      "+2 points for Strict compliance (host/network isolation).",
      "+2 points if IaaS (On-Demand or Reserved) is the lowest-cost cloud option.",
    ],
  },
];

const DEPLOYMENT_RULES = [
  {
    model: "Community",
    rules: [
      "+6 points when infrastructure is shared across a consortium (colleges, agencies, research partners).",
    ],
  },
  {
    model: "Hybrid",
    rules: [
      "+5 points when integrating with existing on-premises or legacy systems.",
      "+4 points when compliance is Strict AND traffic is Spiky or Seasonal (sensitive core private, peak burst in public cloud).",
      "+3 points when compliance is Regulated.",
    ],
  },
  {
    model: "Private",
    rules: [
      "+5 points when compliance is Strict (single-tenant isolation and residency).",
      "+2 points when compliance is Regulated.",
      "+2 points when compliance is Strict AND traffic is Steady.",
      "+1 point if On-Premise is cheapest on a 30-day amortized basis.",
    ],
  },
  {
    model: "Public",
    rules: [
      "+4 points when compliance is Standard.",
      "+3 points when traffic is Spiky or Seasonal (non-strict compliance, non-consortium).",
    ],
  },
];

export default function HowWeDecidePage() {
  const { autoscaling, billing, iaas, paas, saas, onPrem } = CLOUDWISE_CONFIG;
  const vms = Object.values(iaas.vms);
  const monthlyCapexAmortized = onPrem.capexTotal / onPrem.amortizationMonths;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
            Transparent Methodology
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            How CloudWise Decides
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Every formula, pricing rate, and scoring rule is read directly from{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              src/config/cloudwise.config.ts
            </code>{" "}
            so calculations and documentation never drift.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Back to Advisor
        </Link>
      </div>

      {/* Pricing & Config Constants */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          1. Single-Source Configuration Parameters
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {CLOUDWISE_CONFIG.hackathon} — Problem {CLOUDWISE_CONFIG.problem} · Currency: {CLOUDWISE_CONFIG.currency} ({CLOUDWISE_CONFIG.currencySymbol})
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Target Util.</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {Math.round(autoscaling.targetUtilization * 100)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Min Instances</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {autoscaling.minInstances}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Scale-Up Delay</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {autoscaling.scaleUpDelayHours} hr
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Month Hours</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {billing.monthHours}h
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Storage Rate</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              ₹{billing.storagePerGbMonth}/GB
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Data-Out Rate</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              ₹{billing.transferOutPerGb}/GB
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-2.5">Offering</th>
                <th scope="col" className="px-4 py-2.5">Rate</th>
                <th scope="col" className="px-4 py-2.5">Capacity</th>
                <th scope="col" className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {vms.map((vm) => (
                <tr key={vm.id}>
                  <th scope="row" className="px-4 py-2.5 font-semibold text-slate-900">
                    {vm.label} (On-Demand)
                  </th>
                  <td className="px-4 py-2.5 font-mono">₹{vm.hourlyRate}/hr</td>
                  <td className="px-4 py-2.5 font-mono">{vm.capacityRps} req/s</td>
                  <td className="px-4 py-2.5 text-slate-600">
                    Reserved: {iaas.reserved.discountMultiplier}x (₹{(vm.hourlyRate * iaas.reserved.discountMultiplier).toFixed(2)}/hr) for {iaas.reserved.commitmentHours}h
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-4 py-2.5 font-semibold text-slate-900">
                  PaaS (Managed)
                </th>
                <td className="px-4 py-2.5 font-mono">₹{paas.hourlyRate}/hr</td>
                <td className="px-4 py-2.5 font-mono">{paas.capacityRps} req/s</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Auto-scaled; storage & egress billed separately
                </td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-2.5 font-semibold text-slate-900">
                  SaaS (Per-User)
                </th>
                <td className="px-4 py-2.5 font-mono">₹{saas.perUserPerMonth}/user/mo</td>
                <td className="px-4 py-2.5 text-slate-600">Managed</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Storage & transfer bundled into subscription
                </td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-2.5 font-semibold text-slate-900">
                  On-Premise
                </th>
                <td className="px-4 py-2.5 font-mono">
                  {formatINR(onPrem.capexTotal)} / {onPrem.amortizationMonths} mo + {formatINR(onPrem.monthlyOpex)}/mo
                </td>
                <td className="px-4 py-2.5 font-mono">{onPrem.capacityRps} req/s</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Amortized: {formatINR(monthlyCapexAmortized, true)} + {formatINR(onPrem.monthlyOpex)} = {formatINR(monthlyCapexAmortized + onPrem.monthlyOpex, true)}/mo per unit
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Elasticity Formula */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          2. 24-Hour Elasticity & SLA Breach Mechanics
        </h2>
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100">
          neededInstances(h) = max({autoscaling.minInstances}, ceil(rps(h) / (capacityRps × {autoscaling.targetUtilization})))
        </div>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
          <li>
            <strong>1-hour scale-up delay:</strong> When demand increases above currently running instances, new instances come online after <span className="font-mono">{autoscaling.scaleUpDelayHours}</span> hour. Scale-down happens immediately when demand drops.
          </li>
          <li>
            <strong>SLA breach hour:</strong> Any hour where <span className="font-mono">runningInstances &lt; neededInstances</span> (provisioned safe capacity falls below incoming RPS).
          </li>
          <li>
            <strong>Over-provisioning waste %:</strong> <span className="font-mono">(totalRawCapacity − totalServedRps) / totalRawCapacity × 100</span>, capturing both target-utilization headroom and instance rounding overhead.
          </li>
          <li>
            <strong>Savings vs fixed peak:</strong> Compares elastic 24-hour running instance-hours (× 30 days) against running <span className="font-mono">peakInstances</span> continuously for all 24h / 720h.
          </li>
        </ul>
      </section>

      {/* Service Model Scoring Rules */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          3. Service Model Scoring Rules (Highest Score Wins)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Tie-break order: IaaS → PaaS → SaaS. Each winning reason dynamically cites your input values.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {SERVICE_RULES.map((item) => (
            <div key={item.model} className={`rounded-xl border p-4 ${item.color}`}>
              <h3 className="text-sm font-bold">{item.model}</h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-snug">
                {item.rules.map((rule, idx) => (
                  <li key={idx}>• {rule}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Deployment Model Scoring Rules */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          4. Deployment Model Scoring Rules (Highest Score Wins)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Tie-break order: Public → Private → Hybrid → Community.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {DEPLOYMENT_RULES.map((item) => (
            <div
              key={item.model}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                {item.model} Cloud
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-snug text-slate-700">
                {item.rules.map((rule, idx) => (
                  <li key={idx}>• {rule}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Bonus Helpers */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          5. Bonus Optimizers & 36-Month Break-Even
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
            <h3 className="text-sm font-semibold text-slate-900">
              36-Month Break-Even Series
            </h3>
            <p className="mt-1">
              Starts On-Premise cumulative cash outlay at upfront CapEx ({formatINR(onPrem.capexTotal)} × server units) and adds monthly OpEx ({formatINR(onPrem.monthlyOpex)} × units). Compares against cumulative monthly spend of the cheapest cloud model scaled by optional monthly traffic growth.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
            <h3 className="text-sm font-semibold text-slate-900">
              Mixed Reserved + On-Demand Optimizer
            </h3>
            <p className="mt-1">
              Sweeps every integer baseline <span className="font-mono">r = 0..peakInstances</span> committed for 720h at {iaas.reserved.discountMultiplier}× hourly rate, covering any hourly burst above <span className="font-mono">r</span> with On-Demand instances, and selects the lowest total monthly bill.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
