"use client";

import type { Control, FieldErrors } from "react-hook-form";
import { Controller } from "react-hook-form";
import type { FeedbackFormData } from "@/lib/validations/feedback";
import { MISSING_FEATURES_OPTIONS } from "@/lib/validations/feedback";
import { PillCheckbox } from "./PillCheckbox";

const SOMETHING_ELSE = "Something else";

type Props = {
  control: Control<FeedbackFormData>;
  errors: FieldErrors<FeedbackFormData>;
};

export function StepFour({ control, errors }: Props) {
  return (
    <div className="animate-fade-in space-y-6">
      <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">Help us build what you actually need</h2>

      <div>
        <label className="mb-2 block text-sm font-semibold text-slate-700">
          What&apos;s currently missing that would make this tool indispensable?
        </label>
        <Controller
          name="missing_features"
          control={control}
          render={({ field }) => (
            <PillCheckbox
              options={MISSING_FEATURES_OPTIONS}
              value={field.value}
              onChange={field.onChange}
              name="missing_features"
            />
          )}
        />
      </div>

      <Controller
        name="missing_features"
        control={control}
        render={({ field }) =>
          field.value.includes(SOMETHING_ELSE) ? (
            <div>
              <label htmlFor="missing_other" className="mb-2 block text-sm font-semibold text-slate-700">
                Something else (please specify)
              </label>
              <Controller
                name="missing_other"
                control={control}
                render={({ field: f }) => (
                  <input
                    id="missing_other"
                    type="text"
                    maxLength={200}
                    className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
                    placeholder="e.g. Custom scoring weights"
                    {...f}
                  />
                )}
              />
            </div>
          ) : (
            <></>
          )
        }
      />

      <div>
        <label htmlFor="open_feedback" className="mb-2 block text-sm font-semibold text-slate-700">
          Anything else you&apos;d like us to know or build? <span className="font-medium text-slate-500">(optional)</span>
        </label>
        <Controller
          name="open_feedback"
          control={control}
          rules={{ maxLength: { value: 400, message: "Max 400 characters" } }}
          render={({ field }) => (
            <textarea
              id="open_feedback"
              rows={3}
              maxLength={400}
              placeholder="Your idea, complaint, or feature request…"
              className="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
              {...field}
            />
          )}
        />
        {errors.open_feedback && <p className="mt-1 text-sm text-rose-500">{errors.open_feedback.message}</p>}
      </div>
    </div>
  );
}
