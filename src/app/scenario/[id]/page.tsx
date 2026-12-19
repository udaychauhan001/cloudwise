import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BreakEvenChart } from "@/components/BreakEvenChart";
import { CostBreakdownTable } from "@/components/CostBreakdownTable";
import { ElasticityChart } from "@/components/ElasticityChart";
import { RecommendationSummary } from "@/components/RecommendationSummary";
import { ScenarioReportActions } from "@/components/ScenarioReportActions";
import { CLOUDWISE_CONFIG } from "@/config/cloudwise.config";
import { getScenarioById, isDatabaseConfigured } from "@/lib/db";

interface ScenarioPageProps {
  params: Promise<{ id: string }>;
}

const SCENARIO_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

async function ScenarioContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!SCENARIO_ID_PATTERN.test(id)) {
    notFound();
  }

  if (!isDatabaseConfigured()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        <h1 className="text-lg font-semibold">Database Not Configured</h1>
        <p className="mt-1">
          Set <code className="font-mono text-xs">DATABASE_URL</code> in your environment to view saved shareable scenarios.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
        >
          Return to Advisor
        </Link>
      </div>
    );
  }

  const scenario = await getScenarioById(id);
  if (!scenario) {
    notFound();
  }

  const { input, result } = scenario;
  const vmLabel = CLOUDWISE_CONFIG.iaas.vms[input.vmTier].label;
  const createdDate = new Date(scenario.createdAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            Saved Scenario · ID {scenario.id}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            {scenario.title}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Saved on {createdDate}
          </p>
        </div>

        <ScenarioReportActions scenarioId={scenario.id} />
      </div>

      {/* Input Snapshot */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">
          Workload Inputs Snapshot
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-6">
          <div>
            <dt className="text-slate-500">Users</dt>
            <dd className="font-mono font-semibold text-slate-900">{input.users}</dd>
          </div>
          <div>
            <dt className="text-slate-500">VM Tier</dt>
            <dd className="font-semibold text-slate-900">{vmLabel}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Storage</dt>
            <dd className="font-mono font-semibold text-slate-900">{input.storageGb} GB</dd>
          </div>
          <div>
            <dt className="text-slate-500">Data Out</dt>
            <dd className="font-mono font-semibold text-slate-900">{input.transferOutGb} GB</dd>
          </div>
          <div>
            <dt className="text-slate-500">Profile / Compliance</dt>
            <dd className="font-semibold capitalize text-slate-900">
              {input.workloadProfile} / {input.complianceLevel}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Constraints</dt>
            <dd className="font-semibold text-slate-900">
              {[
                input.osControlRequired ? "OS control" : null,
                input.hasLegacySystems ? "Legacy" : null,
                input.isSharedConsortium ? "Consortium" : null,
                input.prefersTurnkeyApp ? "Turnkey" : null,
              ]
                .filter(Boolean)
                .join(", ") || "None"}
            </dd>
          </div>
        </dl>
      </section>

      <RecommendationSummary result={result} title={scenario.title} />
      <CostBreakdownTable costComparison={result.costComparison} />
      <ElasticityChart elasticity={result.elasticity} />
      <BreakEvenChart
        breakEven={result.breakEven}
        mixedFleet={result.mixedFleet}
      />
    </div>
  );
}

export default function ScenarioPage({ params }: ScenarioPageProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            Loading saved scenario...
          </div>
        }
      >
        <ScenarioContent params={params} />
      </Suspense>
    </div>
  );
}
