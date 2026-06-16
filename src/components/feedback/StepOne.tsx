"use client";

import type { Control, FieldErrors } from "react-hook-form";
import { Controller } from "react-hook-form";
import type { FeedbackFormData } from "@/lib/validations/feedback";
import { ROLE_OPTIONS, RESUMES_PER_ROLE_OPTIONS } from "@/lib/validations/feedback";

type Props = {
  control: Control<FeedbackFormData>;
  errors: FieldErrors<FeedbackFormData>;
};

export function StepOne({ control, errors }: Props) {
  return (
    <div className="animate-fade-in space-y-6">
      <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">Tell us a little about yourself</h2>

      <div>
        <label htmlFor="role" className="mb-2 block text-sm font-semibold text-slate-700">
          What best describes your role? <span className="text-rose-500">*</span>
        </label>
        <Controller
          name="role"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="role"
              className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
              {...field}
            >
              <option value="">Select…</option>
              {ROLE_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.role && <p className="mt-1 text-sm text-rose-500">{errors.role.message}</p>}
      </div>

      <div>
        <label htmlFor="resumes_per_role" className="mb-2 block text-sm font-semibold text-slate-700">
          How many resumes do you typically review per open role? <span className="text-rose-500">*</span>
        </label>
        <Controller
          name="resumes_per_role"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="resumes_per_role"
              className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
              {...field}
            >
              <option value="">Select…</option>
              {RESUMES_PER_ROLE_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.resumes_per_role && <p className="mt-1 text-sm text-rose-500">{errors.resumes_per_role.message}</p>}
      </div>
    </div>
  );
}
