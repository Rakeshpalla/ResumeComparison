"use client";

import type { Control, FieldErrors } from "react-hook-form";
import { Controller } from "react-hook-form";
import type { FeedbackFormData } from "@/lib/validations/feedback";
import { DISAPPEAR_OPTIONS, WOULD_RECOMMEND_OPTIONS } from "@/lib/validations/feedback";

type Props = {
  control: Control<FeedbackFormData>;
  errors: FieldErrors<FeedbackFormData>;
};

/**
 * Step 5: Value Exchange — disappear reaction, would recommend. (No email collection.)
 */
export function StepFive({ control, errors }: Props) {
  return (
    <div className="animate-fade-in space-y-6">
      <h2 className="subheading">Last step</h2>

      <div>
        <label htmlFor="disappear_reaction" className="mb-2 block font-semibold">
          If this tool disappeared tomorrow, what would you do? <span className="text-bad">*</span>
        </label>
        <Controller
          name="disappear_reaction"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="disappear_reaction"
              className="input"
              {...field}
            >
              <option value="">Select…</option>
              {DISAPPEAR_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.disappear_reaction && <p className="mt-1 text-bad">{errors.disappear_reaction.message}</p>}
      </div>

      <div>
        <label htmlFor="would_recommend" className="mb-2 block font-semibold">
          Would you recommend HireSignal to a colleague? <span className="text-bad">*</span>
        </label>
        <Controller
          name="would_recommend"
          control={control}
          rules={{ required: "Required" }}
          render={({ field }) => (
            <select
              id="would_recommend"
              className="input"
              {...field}
            >
              <option value="">Select…</option>
              {WOULD_RECOMMEND_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          )}
        />
        {errors.would_recommend && <p className="mt-1 text-bad">{errors.would_recommend.message}</p>}
      </div>
    </div>
  );
}
