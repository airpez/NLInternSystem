"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  APPLICANT_FIELDS,
  derivedMax,
  emptyRules,
  positiveMax,
  withDerivedMax,
  type CountArea,
  type FactorDef,
  type FactorStyle,
  type LevelDef,
  type LevelMap,
  type RubricRules,
  type SumPart,
} from "@/lib/rubric";
import { defaultFactorInstruction } from "@/lib/rubric-ai";
import { unmappedFormQuestions } from "@/lib/form-question-changes";
import { scoreRubric, tierLabel, type ScoreSubject } from "@/lib/rubric-score";
import { approveRubricAction, copyRubricAction, rescorePositionAction, saveRubricAction } from "@/server/rubric-actions";

type EditorRubric = {
  id: string;
  version: number;
  status: string;
  title: string;
  factors: FactorDef[];
  rules: RubricRules;
};

const fieldClass = "h-9 w-full rounded-md border border-border bg-white px-2 text-sm";

function styleLabel(style: FactorStyle) {
  if (style === "pick_one") return "Pick one";
  if (style === "count") return "Count";
  if (style === "sum_parts") return "Sum of parts";
  if (style === "bonus") return "Bonus";
  return "Deduction";
}

export function ScoringEditor({
  slug,
  positionId,
  rubric,
  formFields,
  previews,
  choices,
  comparisons,
  aiReason,
}: {
  slug: string;
  positionId: string;
  rubric: EditorRubric;
  formFields: { key: string; label: string }[];
  previews: { applicationId: string; name: string; subject: ScoreSubject }[];
  choices: { id: string; label: string }[];
  comparisons: { name: string; before: string; after: string }[];
  aiReason: string;
}) {
  const locked = rubric.status !== "draft";
  const [title, setTitle] = useState(rubric.title);
  const [factors, setFactors] = useState(rubric.factors);
  const [rules, setRules] = useState<RubricRules>(rubric.rules ?? emptyRules());
  const [previewId, setPreviewId] = useState(previews[0]?.applicationId ?? "");
  const [openFactors, setOpenFactors] = useState<Record<string, boolean>>({});
  const max = positiveMax(factors);
  const unmapped = unmappedFormQuestions(formFields, factors);
  const payload = JSON.stringify({ title, factors: factors.map(withDerivedMax), rules });
  const preview = previews.find((item) => item.applicationId === previewId) ?? previews[0];
  const scored = useMemo(() => {
    if (!preview) return null;
    return scoreRubric({
      rubric: { id: rubric.id, version: rubric.version, title, factors, rules },
      subject: preview.subject,
    });
  }, [factors, preview, rubric.id, rubric.version, rules, title]);

  function updateFactor(index: number, next: FactorDef) {
    setFactors((current) => current.map((factor, item) => (item === index ? withDerivedMax(next) : factor)));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block min-w-64 flex-1">
          <Label>Rubric title</Label>
          <Input disabled={locked} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <p className="text-sm">
          v{rubric.version} · {rubric.status}
          <span className={max === 100 ? "ml-3 text-muted" : "ml-3 text-warning"}>
            Running max {max}
            {max === 100 ? "" : ". This is not 100."}
          </span>
        </p>
      </div>
      <p className="text-sm text-muted">
        Tiers, cutoffs, and flags are labels only. Saving a rubric never changes a stage, never rejects anyone, and never sends email. {aiReason}
      </p>
      {unmapped.length ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {unmapped.map((field) => (
            <span key={field.key} className="inline-flex items-center gap-1 rounded-md bg-[#f7f3ea] px-2 py-1">
              {field.label}
              <Badge variant="neutral">Unmapped</Badge>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setOpenFactors(Object.fromEntries(factors.map((factor) => [factor.key, true])))}>
          Expand all
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpenFactors(Object.fromEntries(factors.map((factor) => [factor.key, false])))}>
          Collapse all
        </Button>
      </div>
      {factors.map((factor, index) => (
        <Collapsible
          key={`${factor.key}-${index}`}
          open={openFactors[factor.key] ?? false}
          onOpenChange={(next) => setOpenFactors((current) => ({ ...current, [factor.key]: next }))}
        >
          <div className="rounded-md border border-border">
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left">
              <span className="font-medium">{factor.name || "Factor"}</span>
              <span className="text-sm text-muted">
                {styleLabel(factor.style)} · {derivedMax(factor)} pts
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <fieldset className="space-y-2 border-t border-border p-3" disabled={locked}>
          <div className="grid gap-2 md:grid-cols-[1.4fr_160px_80px]">
            <label>
              <Label>Factor</Label>
              <Input
                value={factor.name}
                onChange={(event) => updateFactor(index, { ...factor, name: event.target.value })}
              />
            </label>
            <label>
              <Label>Style</Label>
              <select
                className={fieldClass}
                value={factor.style}
                onChange={(event) => updateFactor(index, restyle(factor, event.target.value as FactorStyle))}
              >
                <option value="pick_one">Pick one</option>
                <option value="count">Count</option>
                <option value="sum_parts">Sum of parts</option>
                <option value="bonus">Bonus</option>
                <option value="deduction">Deduction</option>
              </select>
            </label>
            <div>
              <Label>Max</Label>
              <p className="pt-2 text-sm font-medium">{derivedMax(factor)}</p>
            </div>
          </div>
          <label className="block">
            <Label>Why it matters</Label>
            <Input value={factor.why} onChange={(event) => updateFactor(index, { ...factor, why: event.target.value })} />
          </label>
          <label className="block">
            <Label>AI prompt</Label>
            <Textarea
              aria-label={`AI prompt for ${factor.name}`}
              rows={6}
              value={factor.aiPrompt ?? ""}
              onChange={(event) => updateFactor(index, { ...factor, aiPrompt: event.target.value })}
            />
            <span className="mt-1 block text-sm text-muted">
              Levels, the JSON shape, and the checks are always added after this text. An empty box uses the built-in instruction.
            </span>
          </label>
          <button
            className="text-sm text-muted underline"
            type="button"
            onClick={() => updateFactor(index, { ...factor, aiPrompt: defaultFactorInstruction(factor) })}
          >
            Reset to default prompt
          </button>
          <FactorBody factor={factor} formFields={formFields} onChange={(next) => updateFactor(index, next)} />
          <button
            className="text-sm text-warning"
            type="button"
            onClick={() => setFactors((current) => current.filter((_, item) => item !== index))}
          >
            Remove factor
          </button>
              </fieldset>
            </CollapsibleContent>
          </div>
        </Collapsible>
      ))}
      {locked ? null : (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setFactors((current) => [
              ...current,
              withDerivedMax({
                key: `factor_${current.length + 1}`,
                name: "New factor",
                maxPoints: 0,
                why: "",
                sortOrder: current.length,
                style: "pick_one",
                levels: [
                  { id: "high", label: "High", points: 0, earns: "" },
                  { id: "low", label: "Low", points: 0, earns: "" },
                ],
              }),
            ])
          }
        >
          Add factor
        </Button>
      )}
      <RulesEditor factors={factors} locked={locked} rules={rules} onChange={setRules} />
      <div className="flex flex-wrap gap-2">
        <form action={saveRubricAction}>
          <input name="rubricId" type="hidden" value={rubric.id} />
          <input name="slug" type="hidden" value={slug} />
          <input name="payload" type="hidden" value={payload} />
          <Button disabled={locked} type="submit">
            Save draft
          </Button>
        </form>
        <form action={approveRubricAction}>
          <input name="rubricId" type="hidden" value={rubric.id} />
          <input name="slug" type="hidden" value={slug} />
          <input name="payload" type="hidden" value={payload} />
          <Button disabled={locked} type="submit" variant="outline">
            Approve
          </Button>
        </form>
        <form action={rescorePositionAction} className="flex flex-wrap items-center gap-2">
          <input name="rubricId" type="hidden" value={rubric.id} />
          <input name="slug" type="hidden" value={slug} />
          <Button type="submit" variant="outline">
            Re-score applicants
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <input name="useAi" type="checkbox" value="1" />
            Ask the AI
          </label>
        </form>
      </div>
      <p className="text-sm text-muted">
        Re-score uses the saved rubric and keeps reviewer choices. Save first if you edited levels. Ask the AI runs only when that box is checked. Opening this page does not score anyone.
      </p>
      {choices.length ? (
        <form action={copyRubricAction} className="flex flex-wrap items-center gap-2">
          <input name="positionId" type="hidden" value={positionId} />
          <input name="slug" type="hidden" value={slug} />
          <select className={fieldClass} name="sourceId" aria-label="Copy a rubric">
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.label}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            Copy onto a new draft
          </Button>
        </form>
      ) : null}
      {comparisons.length ? (
        <div>
          <h3 className="font-medium">Before and after</h3>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs tracking-wide text-muted uppercase">
                <th className="py-1">Applicant</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {comparisons.map((row) => (
                <tr key={row.name} className="border-t border-border">
                  <td className="py-1">{row.name}</td>
                  <td>{row.before}</td>
                  <td>{row.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="rounded-md bg-[#f7f3ea] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Live preview</h3>
          <select className={fieldClass} aria-label="Preview applicant" value={preview?.applicationId ?? ""} onChange={(event) => setPreviewId(event.target.value)}>
            {previews.length === 0 ? <option value="">No applicants yet</option> : null}
            {previews.map((item) => (
              <option key={item.applicationId} value={item.applicationId}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        {scored ? (
          <div className="mt-2 space-y-1 text-sm">
            <p>
              Total {scored.total ?? "—"} · {tierLabel(scored)}
              {scored.bank ? ` · ${scored.bank}` : ""}
            </p>
            {scored.flags.map((flag) => (
              <p key={flag.id}>Flag: {flag.label}</p>
            ))}
            {scored.factors.map((factor) => (
              <p key={factor.key}>
                {factor.name}: {factor.applied ? `${factor.applied.points} · ${factor.applied.label}` : "Needs a person"}
                {factor.applied?.evidence ? ` · ${factor.applied.evidence}` : ""}
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Add an applicant to preview a score.</p>
        )}
      </div>
    </div>
  );
}

function FactorBody({
  factor,
  formFields,
  onChange,
}: {
  factor: FactorDef;
  formFields: { key: string; label: string }[];
  onChange: (factor: FactorDef) => void;
}) {
  if (factor.style === "count") {
    return (
      <div className="space-y-2">
        {(factor.areas ?? []).map((area, index) => (
          <div key={area.id} className="grid gap-2 md:grid-cols-2">
            <Input
              aria-label={`${area.label} name`}
              value={area.label}
              onChange={(event) => {
                const areas = factor.areas?.slice() ?? [];
                areas[index] = { ...area, label: event.target.value };
                onChange({ ...factor, areas });
              }}
            />
            <Input
              aria-label={`${area.label} detail`}
              value={area.detail}
              onChange={(event) => {
                const areas = factor.areas?.slice() ?? [];
                areas[index] = { ...area, detail: event.target.value };
                onChange({ ...factor, areas });
              }}
            />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {(factor.countPoints ?? []).map((row, index) => (
            <label key={row.count} className="text-sm">
              {row.count} =
              <Input
                aria-label={`Points for ${row.count}`}
                className="ml-1 inline-block w-16"
                type="number"
                value={row.points}
                onChange={(event) => {
                  const countPoints = factor.countPoints?.slice() ?? [];
                  countPoints[index] = { ...row, points: Number(event.target.value) };
                  onChange({ ...factor, countPoints });
                }}
              />
            </label>
          ))}
        </div>
      </div>
    );
  }
  if (factor.style === "sum_parts") {
    return (
      <div className="space-y-3">
        {(factor.parts ?? []).map((part, partIndex) => (
          <div key={part.id}>
            <Input
              aria-label="Part name"
              value={part.name}
              onChange={(event) => {
                const parts = factor.parts?.slice() ?? [];
                parts[partIndex] = { ...part, name: event.target.value };
                onChange({ ...factor, parts });
              }}
            />
            <LevelRows
              formFields={formFields}
              levels={part.levels}
              onChange={(levels) => {
                const parts = factor.parts?.slice() ?? [];
                parts[partIndex] = { ...part, levels };
                onChange({ ...factor, parts });
              }}
            />
          </div>
        ))}
      </div>
    );
  }
  return <LevelRows formFields={formFields} levels={factor.levels ?? []} onChange={(levels) => onChange({ ...factor, levels })} />;
}

function LevelRows({
  levels,
  formFields,
  onChange,
}: {
  levels: LevelDef[];
  formFields: { key: string; label: string }[];
  onChange: (levels: LevelDef[]) => void;
}) {
  return (
    <div className="space-y-2">
      {levels.map((level, index) => (
        <div key={level.id} className="grid gap-2 md:grid-cols-[90px_1fr_1.4fr]">
          <Input
            aria-label={`${level.label} points`}
            type="number"
            value={level.points}
            onChange={(event) => replaceLevel(levels, index, { ...level, points: Number(event.target.value) }, onChange)}
          />
          <Input
            aria-label={`${level.label} label`}
            value={level.label}
            onChange={(event) => replaceLevel(levels, index, { ...level, label: event.target.value }, onChange)}
          />
          <Input
            aria-label={`${level.label} what earns it`}
            value={level.earns}
            onChange={(event) => replaceLevel(levels, index, { ...level, earns: event.target.value }, onChange)}
          />
          <div className="md:col-span-3">
            <MapEditor
              formFields={formFields}
              map={level.map}
              onChange={(map) => replaceLevel(levels, index, { ...level, map }, onChange)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function MapEditor({
  map,
  formFields,
  onChange,
}: {
  map?: LevelMap;
  formFields: { key: string; label: string }[];
  onChange: (map?: LevelMap) => void;
}) {
  const source = map?.source ?? "";
  return (
    <div className="grid gap-2 md:grid-cols-4">
      <select
        aria-label="Map source"
        className={fieldClass}
        value={source}
        onChange={(event) => {
          const next = event.target.value;
          if (!next) onChange(undefined);
          else if (next === "resume_file") onChange({ source: "resume_file", op: "present" });
          else if (next === "form") onChange({ source: "form", key: formFields[0]?.key ?? "answer", op: "equals", value: "" });
          else onChange({ source: "applicant", key: "us_based", op: "boolean", value: "true" });
        }}
      >
        <option value="">Not mapped · judgment</option>
        <option value="applicant">Applicant field</option>
        <option value="form">Form answer</option>
        <option value="resume_file">Resume file</option>
      </select>
      {map?.source === "applicant" ? (
        <select
          aria-label="Applicant field"
          className={fieldClass}
          value={map.key}
          onChange={(event) => onChange({ ...map, key: event.target.value as typeof map.key })}
        >
          {APPLICANT_FIELDS.map((field) => (
            <option key={field} value={field}>
              {field.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      ) : null}
      {map?.source === "form" ? (
        <select
          aria-label="Form field"
          className={fieldClass}
          value={map.key}
          onChange={(event) => onChange({ ...map, key: event.target.value })}
        >
          {formFields.map((field) => (
            <option key={field.key} value={field.key}>
              {field.label}
            </option>
          ))}
        </select>
      ) : null}
      {map && map.source !== "resume_file" ? (
        <select
          aria-label="Match"
          className={fieldClass}
          value={map.op}
          onChange={(event) => onChange({ ...map, op: event.target.value as LevelMap["op"] } as LevelMap)}
        >
          <option value="equals">equals</option>
          <option value="contains">contains</option>
          <option value="present">is filled</option>
          <option value="absent">is empty</option>
          {map.source === "applicant" ? <option value="boolean">boolean</option> : null}
        </select>
      ) : null}
      {map && map.source !== "resume_file" && map.op !== "present" && map.op !== "absent" ? (
        <Input
          aria-label="Match value"
          value={typeof map.value === "string" ? map.value : ""}
          onChange={(event) => onChange({ ...map, value: event.target.value })}
        />
      ) : null}
    </div>
  );
}

function RulesEditor({
  rules,
  factors,
  locked,
  onChange,
}: {
  rules: RubricRules;
  factors: FactorDef[];
  locked: boolean;
  onChange: (rules: RubricRules) => void;
}) {
  return (
    <fieldset className="space-y-3" disabled={locked}>
      <h3 className="font-medium">Rules</h3>
      {rules.cutoffs.map((cutoff, index) => (
        <div key={cutoff.id} className="grid gap-2 md:grid-cols-4">
          <Input aria-label="Cutoff id" value={cutoff.id} onChange={(event) => editCutoff(rules, index, { ...cutoff, id: event.target.value }, onChange)} />
          <Input aria-label="Cutoff label" value={cutoff.label} onChange={(event) => editCutoff(rules, index, { ...cutoff, label: event.target.value }, onChange)} />
          <select
            aria-label="Cutoff factor"
            className={fieldClass}
            value={cutoff.when.factorKey}
            onChange={(event) => editCutoff(rules, index, { ...cutoff, when: { ...cutoff.when, factorKey: event.target.value } }, onChange)}
          >
            {factors.map((factor) => (
              <option key={factor.key} value={factor.key}>
                {factor.name}
              </option>
            ))}
          </select>
          <Input
            aria-label="Cutoff level id"
            value={cutoff.when.levelId}
            onChange={(event) => editCutoff(rules, index, { ...cutoff, when: { ...cutoff.when, levelId: event.target.value } }, onChange)}
          />
          <p className="text-sm text-muted md:col-span-4">{effectText(cutoff.effect)}</p>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        {rules.tiers.map((tier, index) => (
          <label key={tier.label} className="text-sm">
            {tier.label} from
            <Input
              aria-label={`${tier.label} minimum`}
              className="ml-1 inline-block w-20"
              type="number"
              value={tier.min}
              onChange={(event) => {
                const tiers = rules.tiers.slice();
                tiers[index] = { ...tier, min: Number(event.target.value) };
                onChange({ ...rules, tiers });
              }}
            />
          </label>
        ))}
      </div>
      <div className="space-y-1">
        {rules.flags.map((flag) => (
          <p key={flag.id} className="text-sm">
            Flag: {flag.label}
          </p>
        ))}
      </div>
      <div className="space-y-1">
        {rules.switches.map((item, index) => (
          <label key={item.id} className="flex items-center gap-2 text-sm">
            <input
              checked={item.enabled}
              type="checkbox"
              onChange={(event) => {
                const switches = rules.switches.slice();
                switches[index] = { ...item, enabled: event.target.checked };
                onChange({ ...rules, switches });
              }}
            />
            {item.label}
          </label>
        ))}
      </div>
      <p className="text-sm text-muted">
        Tie-break:{" "}
        {rules.tieBreak.map((item) => (item.type === "earlier_application" ? "earlier application" : item.factorKey)).join(", then ")}
      </p>
    </fieldset>
  );
}

function effectText(effect: RubricRules["cutoffs"][number]["effect"]) {
  if (effect.type === "not_eligible") return "Effect: mark not eligible";
  if (effect.type === "cap_total") return `Effect: cap total at ${effect.cap}`;
  return `Effect: move to ${effect.bank}, not ranked`;
}

function editCutoff(
  rules: RubricRules,
  index: number,
  cutoff: RubricRules["cutoffs"][number],
  onChange: (rules: RubricRules) => void,
) {
  const cutoffs = rules.cutoffs.slice();
  cutoffs[index] = cutoff;
  onChange({ ...rules, cutoffs });
}

function replaceLevel(levels: LevelDef[], index: number, level: LevelDef, onChange: (levels: LevelDef[]) => void) {
  const next = levels.slice();
  next[index] = level;
  onChange(next);
}

function restyle(factor: FactorDef, style: FactorStyle): FactorDef {
  const next: FactorDef = { ...factor, style };
  if (style === "count" && !next.areas?.length) {
    next.areas = [{ id: "area", label: "Area", detail: "" } satisfies CountArea];
    next.countPoints = [
      { count: 1, points: 1 },
      { count: 0, points: 0 },
    ];
  }
  if (style === "sum_parts" && !next.parts?.length) {
    next.parts = [{ id: "part", name: "Part", levels: [{ id: "high", label: "High", points: 0, earns: "" }] } satisfies SumPart];
  }
  if ((style === "pick_one" || style === "bonus" || style === "deduction") && !next.levels?.length) {
    next.levels = [
      { id: "yes", label: style === "deduction" ? "Deduct" : "Yes", points: style === "deduction" ? -1 : 1, earns: "" },
      { id: "no", label: "No", points: 0, earns: "" },
    ];
  }
  return withDerivedMax(next);
}
