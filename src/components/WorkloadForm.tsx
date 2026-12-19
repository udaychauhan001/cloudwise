"use client";

import { useId, useState } from "react";
import { CLOUDWISE_CONFIG, type VmTierId } from "@/config/cloudwise.config";
import { WORKLOAD_PRESETS } from "@/lib/presets";
import type {
  ComplianceLevel,
  OpsExpertise,
  ScenarioInput,
  WorkloadProfile,
} from "@/lib/types";

interface WorkloadFormProps {
  value: ScenarioInput;
  onChange: (next: ScenarioInput) => void;
  onSaveScenario?: () => void;
  isSaving?: boolean;
  saveStatus?: { type: "success" | "error"; message: string; url?: string } | null;
}

const VM_TIERS = Object.values(CLOUDWISE_CONFIG.iaas.vms);
const WORKLOAD_PROFILES: Array<{ value: WorkloadProfile; label: string }> = [
  { value: "steady", label: "Steady" },
  { value: "spiky", label: "Spiky" },
  { value: "seasonal", label: "Seasonal" },
];
const OPS_LEVELS: Array<{ value: OpsExpertise; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const COMPLIANCE_LEVELS: Array<{ value: ComplianceLevel; label: string }> = [
  { value: "standard", label: "Standard" },
  { value: "regulated", label: "Regulated" },
  { value: "strict", label: "Strict" },
];

export function WorkloadForm({
  value,
  onChange,
  onSaveScenario,
  isSaving = false,
  saveStatus = null,
}: WorkloadFormProps) {
  const formId = useId();
  const [aiPrompt, setAiPrompt] = useState("");
  const [isParsingAi, setIsParsingAi] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [showAllHours, setShowAllHours] = useState(false);

  const peakRps = Math.max(...value.hourlyRps, 1);

  function updateField<K extends keyof ScenarioInput>(
    key: K,
    fieldValue: ScenarioInput[K]
  ) {
    onChange({ ...value, [key]: fieldValue });
  }

  function updateHourRps(hour: number, raw: string) {
    const num = Number(raw);
    const safe = Number.isFinite(num) && num >= 0 ? Math.min(num, 1_000_000) : 0;
    const nextRps = [...value.hourlyRps];
    nextRps[hour] = safe;
    updateField("hourlyRps", nextRps);
  }

  function scaleCurve(factor: number) {
    const nextRps = value.hourlyRps.map((rps) =>
      Math.max(0, Math.round(rps * factor))
    );
    updateField("hourlyRps", nextRps);
  }

  function applyFlatCurve(rpsValue: number) {
    const safe = Math.max(0, Math.round(rpsValue));
    updateField(
      "hourlyRps",
      Array.from({ length: 24 }, () => safe)
    );
  }

  async function handleAiParse() {
    const trimmed = aiPrompt.trim();
    if (!trimmed) {
      setAiStatus("Enter a short workload description first.");
      return;
    }

    setIsParsingAi(true);
    setAiStatus(null);
    try {
      const response = await fetch("/api/parse-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const payload = (await response.json()) as {
        source?: string;
        matchedPreset?: string;
        note?: string;
        input?: ScenarioInput;
      };

      if (payload.input) {
        onChange({
          ...value,
          ...payload.input,
          growthMonthlyPercent:
            payload.input.growthMonthlyPercent ?? value.growthMonthlyPercent ?? 2,
        });
        setAiStatus(
          payload.source === "huggingface"
            ? "Parsed with Hugging Face AI."
            : `Filled using smart parser (${payload.matchedPreset ?? "preset match"}).`
        );
      } else {
        setAiStatus("Could not parse workload description. Try editing fields directly.");
      }
    } catch {
      setAiStatus("Network error while parsing description.");
    } finally {
      setIsParsingAi(false);
    }
  }

  return (
    <form
      aria-labelledby={`${formId}-heading`}
      onSubmit={(e) => {
        e.preventDefault();
        onSaveScenario?.();
      }}
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs print:hidden"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2
            id={`${formId}-heading`}
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Workload Profile
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Adjust traffic, storage, and compliance to recalculate live.
          </p>
        </div>
      </div>

      {/* Optional Plain-English AI Fill */}
      <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-blue-50/50 p-3.5">
        <label
          htmlFor={`${formId}-ai-prompt`}
          className="block text-xs font-semibold text-indigo-950"
        >
          Describe in plain English{" "}
          <span className="font-normal text-indigo-600">(optional AI fill)</span>
        </label>
        <div className="mt-2 flex flex-col gap-2">
          <textarea
            id={`${formId}-ai-prompt`}
            name="aiPrompt"
            rows={2}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="e.g., Regulated fintech app for 300 users with 400 req/s spikes, 1 TB storage, legacy ERP"
            className="w-full resize-y rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAiParse}
              disabled={isParsingAi}
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {isParsingAi ? "Parsing..." : "Auto-fill from text"}
            </button>
            {aiStatus && (
              <span
                role="status"
                aria-live="polite"
                className="text-right text-[11px] font-medium text-indigo-800"
              >
                {aiStatus}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Quick Presets */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Quick Presets
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {WORKLOAD_PRESETS.map((preset) => {
            const isSelected = value.title === preset.input.title;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...preset.input, hourlyRps: [...preset.input.hourlyRps] })}
                className={`rounded-xl border px-3 py-2.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className="block text-xs font-semibold text-slate-900">
                  {preset.label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
                  {preset.tagline}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Scenario Title */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor={`${formId}-title`}
          className="text-xs font-medium text-slate-700"
        >
          Scenario name
        </label>
        <input
          id={`${formId}-title`}
          name="title"
          type="text"
          maxLength={120}
          value={value.title ?? ""}
          onChange={(e) => updateField("title", e.target.value)}
          placeholder="e.g., College ERP Peak Semester"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
        />
      </div>

      {/* Core Numeric Inputs */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${formId}-users`}
            className="text-xs font-medium text-slate-700"
          >
            Active users
          </label>
          <input
            id={`${formId}-users`}
            name="users"
            type="number"
            min={0}
            max={1000000}
            step={1}
            value={value.users}
            onChange={(e) =>
              updateField("users", Math.max(0, Number(e.target.value) || 0))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${formId}-growth`}
            className="text-xs font-medium text-slate-700"
          >
            Monthly growth (%)
          </label>
          <input
            id={`${formId}-growth`}
            name="growthMonthlyPercent"
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={value.growthMonthlyPercent ?? 0}
            onChange={(e) =>
              updateField(
                "growthMonthlyPercent",
                Math.min(100, Math.max(0, Number(e.target.value) || 0))
              )
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${formId}-storage`}
            className="text-xs font-medium text-slate-700"
          >
            Storage (GB/mo)
          </label>
          <input
            id={`${formId}-storage`}
            name="storageGb"
            type="number"
            min={0}
            max={1000000}
            step={10}
            value={value.storageGb}
            onChange={(e) =>
              updateField("storageGb", Math.max(0, Number(e.target.value) || 0))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={`${formId}-transfer`}
            className="text-xs font-medium text-slate-700"
          >
            Data out (GB/mo)
          </label>
          <input
            id={`${formId}-transfer`}
            name="transferOutGb"
            type="number"
            min={0}
            max={1000000}
            step={10}
            value={value.transferOutGb}
            onChange={(e) =>
              updateField(
                "transferOutGb",
                Math.max(0, Number(e.target.value) || 0)
              )
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
          />
        </div>
      </div>

      {/* VM Tier Radio Group */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-slate-700">
          IaaS VM Tier
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {VM_TIERS.map((tier) => {
            const id = `${formId}-vm-${tier.id}`;
            const checked = value.vmTier === tier.id;
            return (
              <label
                key={tier.id}
                htmlFor={id}
                className={`cursor-pointer rounded-xl border px-2.5 py-2 text-center transition-colors ${
                  checked
                    ? "border-blue-600 bg-blue-50 text-blue-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <input
                  id={id}
                  type="radio"
                  name={`${formId}-vmTier`}
                  value={tier.id}
                  checked={checked}
                  onChange={() => updateField("vmTier", tier.id as VmTierId)}
                  className="sr-only"
                />
                <span className="block text-xs font-semibold">
                  {tier.label.replace("VM ", "")}
                </span>
                <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                  ₹{tier.hourlyRate}/hr · {tier.capacityRps} rps
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Workload Profile Radio Group */}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium text-slate-700">
          Traffic pattern
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {WORKLOAD_PROFILES.map((item) => {
            const id = `${formId}-prof-${item.value}`;
            const checked = value.workloadProfile === item.value;
            return (
              <label
                key={item.value}
                htmlFor={id}
                className={`cursor-pointer rounded-lg border px-2 py-1.5 text-center text-xs font-medium transition-colors ${
                  checked
                    ? "border-blue-600 bg-blue-50 text-blue-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <input
                  id={id}
                  type="radio"
                  name={`${formId}-workloadProfile`}
                  value={item.value}
                  checked={checked}
                  onChange={() => updateField("workloadProfile", item.value)}
                  className="sr-only"
                />
                {item.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Team Ops & Compliance */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-slate-700">
            Team ops expertise
          </legend>
          <div className="grid grid-cols-3 gap-1">
            {OPS_LEVELS.map((item) => {
              const id = `${formId}-ops-${item.value}`;
              const checked = value.teamOpsExpertise === item.value;
              return (
                <label
                  key={item.value}
                  htmlFor={id}
                  className={`cursor-pointer rounded-lg border px-1.5 py-1.5 text-center text-[11px] font-medium transition-colors ${
                    checked
                      ? "border-blue-600 bg-blue-50 text-blue-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    id={id}
                    type="radio"
                    name={`${formId}-ops`}
                    value={item.value}
                    checked={checked}
                    onChange={() => updateField("teamOpsExpertise", item.value)}
                    className="sr-only"
                  />
                  {item.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-slate-700">
            Compliance
          </legend>
          <div className="grid grid-cols-3 gap-1">
            {COMPLIANCE_LEVELS.map((item) => {
              const id = `${formId}-comp-${item.value}`;
              const checked = value.complianceLevel === item.value;
              return (
                <label
                  key={item.value}
                  htmlFor={id}
                  className={`cursor-pointer rounded-lg border px-1 py-1.5 text-center text-[11px] font-medium transition-colors ${
                    checked
                      ? "border-blue-600 bg-blue-50 text-blue-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    id={id}
                    type="radio"
                    name={`${formId}-comp`}
                    value={item.value}
                    checked={checked}
                    onChange={() => updateField("complianceLevel", item.value)}
                    className="sr-only"
                  />
                  {item.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      {/* Boolean Toggles */}
      <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <legend className="px-1 text-xs font-semibold text-slate-700">
          Architecture Constraints
        </legend>

        <div className="flex items-start gap-2.5">
          <input
            id={`${formId}-os-control`}
            name="osControlRequired"
            type="checkbox"
            checked={value.osControlRequired}
            onChange={(e) => updateField("osControlRequired", e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          <label
            htmlFor={`${formId}-os-control`}
            className="cursor-pointer text-xs leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-900">
              OS-level control required
            </span>
            <span className="block text-[11px] text-slate-500">
              Custom kernel, root access, or special networking (favors IaaS)
            </span>
          </label>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id={`${formId}-legacy`}
            name="hasLegacySystems"
            type="checkbox"
            checked={value.hasLegacySystems}
            onChange={(e) => updateField("hasLegacySystems", e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          <label
            htmlFor={`${formId}-legacy`}
            className="cursor-pointer text-xs leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-900">
              On-campus / legacy data integration
            </span>
            <span className="block text-[11px] text-slate-500">
              Existing local servers or ERP databases (favors Hybrid)
            </span>
          </label>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id={`${formId}-consortium`}
            name="isSharedConsortium"
            type="checkbox"
            checked={value.isSharedConsortium}
            onChange={(e) =>
              updateField("isSharedConsortium", e.target.checked)
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          <label
            htmlFor={`${formId}-consortium`}
            className="cursor-pointer text-xs leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-900">
              Shared consortium / multi-org
            </span>
            <span className="block text-[11px] text-slate-500">
              Common governance across colleges/agencies (favors Community)
            </span>
          </label>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id={`${formId}-turnkey`}
            name="prefersTurnkeyApp"
            type="checkbox"
            checked={value.prefersTurnkeyApp}
            onChange={(e) => updateField("prefersTurnkeyApp", e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          <label
            htmlFor={`${formId}-turnkey`}
            className="cursor-pointer text-xs leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-900">
              Prefer turnkey software
            </span>
            <span className="block text-[11px] text-slate-500">
              Ready-to-use subscription with zero ops (favors SaaS)
            </span>
          </label>
        </div>
      </fieldset>

      {/* 24-Hour RPS Traffic Curve Editor */}
      <fieldset className="space-y-2.5 rounded-xl border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold text-slate-700">
          24-Hour Traffic Curve (req/s)
        </legend>

        {/* Mini visual bar chart */}
        <div
          aria-hidden="true"
          className="flex h-16 items-end gap-0.5 rounded-lg bg-slate-50 px-1.5 pb-1 pt-2"
        >
          {value.hourlyRps.map((rps, hour) => {
            const heightPct = Math.max(6, Math.round((rps / peakRps) * 100));
            return (
              <div
                key={hour}
                title={`${String(hour).padStart(2, "0")}:00 — ${rps} req/s`}
                className="flex-1 rounded-t-xs bg-blue-500/80 transition-all"
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => scaleCurve(0.75)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50"
            >
              -25%
            </button>
            <button
              type="button"
              onClick={() => scaleCurve(1.25)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50"
            >
              +25%
            </button>
            <button
              type="button"
              onClick={() =>
                applyFlatCurve(
                  Math.round(
                    value.hourlyRps.reduce((s, v) => s + v, 0) / 24
                  )
                )
              }
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-50"
            >
              Flatten
            </button>
          </div>

          <button
            type="button"
            aria-expanded={showAllHours}
            aria-controls={`${formId}-rps-grid`}
            onClick={() => setShowAllHours((prev) => !prev)}
            className="text-[11px] font-semibold text-blue-700 hover:underline"
          >
            {showAllHours ? "Compact view" : "Edit all 24 hours"}
          </button>
        </div>

        <div
          id={`${formId}-rps-grid`}
          className={`grid grid-cols-4 gap-1.5 ${showAllHours ? "" : "max-h-40 overflow-y-auto pr-1"}`}
        >
          {value.hourlyRps.map((rps, hour) => (
            <div key={hour} className="flex flex-col">
              <label
                htmlFor={`${formId}-h-${hour}`}
                className="font-mono text-[10px] text-slate-500"
              >
                {String(hour).padStart(2, "0")}h
              </label>
              <input
                id={`${formId}-h-${hour}`}
                name={`hourlyRps_${hour}`}
                type="number"
                min={0}
                max={1000000}
                value={rps}
                onChange={(e) => updateHourRps(hour, e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1 font-mono text-[11px] text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-blue-600"
              />
            </div>
          ))}
        </div>
      </fieldset>

      {/* Primary Save Action */}
      {onSaveScenario && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isSaving ? "Saving scenario..." : "Save & Share Scenario"}
          </button>

          {saveStatus && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-lg px-3 py-2 text-xs ${
                saveStatus.type === "success"
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border border-rose-200 bg-rose-50 text-rose-900"
              }`}
            >
              <p>{saveStatus.message}</p>
              {saveStatus.url && (
                <a
                  href={saveStatus.url}
                  className="mt-1 inline-block font-semibold text-emerald-800 underline"
                >
                  Open {saveStatus.url}
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </form>
  );
}
