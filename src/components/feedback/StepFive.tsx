"use client";

import type { Control, FieldErrors } from "react-hook-form";
import { Controller } from "react-hook-form";
import type { FeedbackFormData } from "@/lib/validations/feedback";
import { DISAPPEAR_OPTIONS, WOULD_RECOMMEND_OPTIONS } from "@/lib/validations/feedback";

type Props = {
  control: Control<FeedbackFormData>;
  errors: FieldErrors<FeedbackFormData>;
};

export function StepFive({ control, errors }: Props) {
  return (
    <div className="animate-fade-in space-y-6">
      <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">Last step — and we&apos;ll give you something useful</h2>

      <div>
        <label htmlFor="disappear_reaction" className="mb-2 block text-sm font-semibold text-slate-700">
          If this tool disappeared tomorrow, what would you do? <span className="text-rose-500">*</span>
        </label>
        <Controller
          name="disappear_reaction"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="disappear_reaction"
              className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
              {...field}
            >
              <option value="">Select…</option>
              {DISAPPEAR_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.disappear_reaction && <p className="mt-1 text-sm text-rose-500">{errors.disappear_reaction.message}</p>}
      </div>

      <div>
        <label htmlFor="would_recommend" className="mb-2 block text-sm font-semibold text-slate-700">
          Would you recommend Resume Comparison Engine to a colleague? <span className="text-rose-500">*</span>
        </label>
        <Controller
          name="would_recommend"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="would_recommend"
              className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
              {...field}
            >
              <option value="">Select…</option>
              {WOULD_RECOMMEND_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.would_recommend && <p className="mt-1 text-sm text-rose-500">{errors.would_recommend.message}</p>}
      </div>
    </div>
  );
}
