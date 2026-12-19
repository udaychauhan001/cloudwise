import { CLOUDWISE_CONFIG } from "@/config/cloudwise.config";
import { formatINR } from "@/lib/format";
import type { EstimationResult } from "@/lib/types";

interface RecommendationSummaryProps {
  result: EstimationResult;
  title?: string;
}

export function RecommendationSummary({
  result,
  title,
}: RecommendationSummaryProps) {
  const { recommendation, costComparison, elasticity } = result;
  const recommendedVmLabel =
    CLOUDWISE_CONFIG.iaas.vms[recommendation.recommendedVmTier].label;

  return (
    <section className="break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            Recommended Architecture
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-950">
            {recommendation.serviceModel} · {recommendation.deploymentModel} Cloud
          </h2>
          {title && (
            <p className="mt-0.5 text-xs text-slate-500">Scenario: {title}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
            Service: {recommendation.serviceModel}
          </span>
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            Deployment: {recommendation.deploymentModel}
          </span>
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
            Suggested Tier: {recommendedVmLabel}
          </span>
        </div>
      </div>

      {/* Headline KPIs */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
          <p className="text-[11px] font-medium text-emerald-800">Cheapest Overall</p>
          <p className="mt-1 font-mono text-base font-bold text-emerald-950 tabular-nums">
            {formatINR(costComparison.cheapestOverall.total)}/mo
          </p>
          <p className="truncate text-[10px] text-emerald-700">
            {costComparison.cheapestOverall.label}
          </p>
        </div>

        <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3">
          <p className="text-[11px] font-medium text-blue-800">Cheapest Cloud</p>
          <p className="mt-1 font-mono text-base font-bold text-blue-950 tabular-nums">
            {formatINR(costComparison.cheapestCloud.total)}/mo
          </p>
          <p className="truncate text-[10px] text-blue-700">
            {costComparison.cheapestCloud.label}
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-600">Peak / Avg RPS</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
            {elasticity.peakRps} / {Math.round(elasticity.avgRps)}
          </p>
          <p className="text-[10px] text-slate-500">requests per second</p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-600">Elastic Savings</p>
          <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
            {formatINR(elasticity.savingsVsFixedPeak30d)}
          </p>
          <p className="text-[10px] text-slate-500">per 30d vs fixed peak</p>
        </div>
      </div>

      {/* Input-driven Reasons */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Why {recommendation.serviceModel}
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
            {recommendation.serviceReasons.map((reason, idx) => (
              <li key={idx} className="flex gap-2">
                <span aria-hidden="true" className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Why {recommendation.deploymentModel} Cloud
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
            {recommendation.deploymentReasons.map((reason, idx) => (
              <li key={idx} className="flex gap-2">
                <span aria-hidden="true" className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-slate-500">
        VM sizing note: {recommendation.vmTierReason}
      </p>
    </section>
  );
}
