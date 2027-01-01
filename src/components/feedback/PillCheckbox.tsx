"use client";

/**
 * Multi-select as pill/tag buttons (not raw checkboxes).
 */
export function PillCheckbox<T extends string>({
  options,
  value,
  onChange,
  disabled,
  name,
}: {
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
  disabled?: boolean;
  name?: string;
}) {
  function toggle(option: T) {
    if (disabled) return;
    const next = value.includes(option)
      ? value.filter((x) => x !== option)
      : [...value, option];
    onChange(next);
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={name}>
      {options.map((option) => {
        const selected = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => toggle(option)}
            className={`min-h-[2.75rem] rounded-[10px] border px-4 py-2 text-left font-medium disabled:opacity-60 ${
              selected
                ? "border-brand bg-brand text-white"
                : "border-field bg-white text-ink hover:bg-mint-light"
            }`}
            aria-pressed={selected}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
