"use client";

import { useState } from "react";
import { calculateFinalMarkNeeded, gradeScale } from "@/lib/grading";

const field = "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900";

export function FinalGradePlanner() {
  const [earned, setEarned] = useState("");
  const [weight, setWeight] = useState("");
  const [target, setTarget] = useState<number>(gradeScale[0].minimum);
  const hasInputs = earned !== "" && weight !== "";
  const needed = hasInputs ? calculateFinalMarkNeeded(Number(earned), Number(weight), target) : null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold text-slate-900">What do I need on the final?</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate-600">Use this when the final is the only assessment left. Enter the weighted points you have already earned toward the full course grade.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-medium">Course points earned so far
          <input className={field} type="number" min="0" max="100" step="any" value={earned} onChange={event => setEarned(event.target.value)} placeholder="e.g. 48" />
        </label>
        <label className="text-sm font-medium">Final weight (%)
          <input className={field} type="number" min="0.01" max="100" step="any" value={weight} onChange={event => setWeight(event.target.value)} placeholder="e.g. 40" />
        </label>
        <label className="text-sm font-medium">Target grade
          <select className={field} value={target} onChange={event => setTarget(Number(event.target.value))}>
            {gradeScale.map(grade => <option key={grade.value} value={grade.minimum}>{grade.label} ({grade.minimum}%)</option>)}
          </select>
        </label>
      </div>
      <p className="mt-4 rounded-lg bg-[#f8ecee] p-3 text-sm text-[#711827]" role="status">
        {!hasInputs ? "Enter your earned points and final weight to see your target score."
          : needed === null ? "Enter a final weight above 0% and earned points no greater than 100 minus the final weight."
          : needed > 100 ? "This target is out of reach with the final alone."
          : needed === 0 ? "Your earned points already reach this grade threshold."
          : <>Aim for at least <strong>{(Math.ceil((needed - 1e-9) * 100) / 100).toFixed(2)}%</strong> on the final.</>}
      </p>
    </section>
  );
}
