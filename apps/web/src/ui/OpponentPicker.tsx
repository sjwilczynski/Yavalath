interface OpponentPickerProps {
  value: "human" | "ai";
  onChange(value: "human" | "ai"): void;
}

export default function OpponentPicker({ value, onChange }: OpponentPickerProps) {
  return (
    <div className="flex gap-3" role="group" aria-label="Choose opponent">
      <button
        onClick={() => onChange("human")}
        aria-pressed={value === "human"}
        className={
          "px-4 py-2 rounded-lg font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)] " +
          (value === "human"
            ? "bg-cell text-table"
            : "bg-transparent text-cell hover:bg-white/10")
        }
      >
        vs Human
      </button>
      <button
        onClick={() => onChange("ai")}
        aria-pressed={value === "ai"}
        className={
          "px-4 py-2 rounded-lg font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)] " +
          (value === "ai"
            ? "bg-cell text-table"
            : "bg-transparent text-cell hover:bg-white/10")
        }
      >
        vs AI
      </button>
    </div>
  );
}
