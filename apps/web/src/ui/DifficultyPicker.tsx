import type { Difficulty } from "@yavalath/ai";

const DESCRIPTIONS: Record<Difficulty, string> = {
  casual: "Makes mistakes — good for beginners",
  skilled: "Solid play, always blocks your wins",
  expert: "Searches deeply, rarely loses",
};

interface DifficultyPickerProps {
  value: Difficulty;
  onChange(value: Difficulty): void;
}

const DIFFICULTIES: Difficulty[] = ["casual", "skilled", "expert"];

export default function DifficultyPicker({
  value,
  onChange,
}: DifficultyPickerProps) {
  return (
    <div className="flex flex-col gap-2" role="group" aria-label="AI difficulty">
      <p className="text-sm text-cell-edge font-medium">Difficulty</p>
      <div className="flex gap-2">
        {DIFFICULTIES.map((d) => (
          <button
            key={d}
            onClick={() => onChange(d)}
            aria-pressed={value === d}
            title={DESCRIPTIONS[d]}
            className={
              "px-3 py-1 rounded-lg text-sm font-semibold capitalize transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)] " +
              (value === d
                ? "bg-cell text-table"
                : "bg-transparent text-cell hover:bg-white/10")
            }
          >
            {d}
          </button>
        ))}
      </div>
      <p className="text-xs text-cell-edge">{DESCRIPTIONS[value]}</p>
    </div>
  );
}
