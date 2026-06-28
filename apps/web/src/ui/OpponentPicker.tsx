interface OpponentPickerProps {
  value: "human" | "ai" | "online";
  onChange(value: "human" | "ai" | "online"): void;
  showOnline?: boolean;
}

export default function OpponentPicker({
  value,
  onChange,
  showOnline = false,
}: OpponentPickerProps) {
  const buttonClass = (active: boolean) =>
    "px-4 py-2 rounded-lg font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)] " +
    (active ? "bg-cell text-table" : "bg-transparent text-cell hover:bg-white/10");

  return (
    <div className="flex gap-3" role="group" aria-label="Choose opponent">
      <button
        onClick={() => onChange("human")}
        aria-pressed={value === "human"}
        className={buttonClass(value === "human")}
      >
        vs Human
      </button>
      <button
        onClick={() => onChange("ai")}
        aria-pressed={value === "ai"}
        className={buttonClass(value === "ai")}
      >
        vs AI
      </button>
      {showOnline && (
        <button
          onClick={() => onChange("online")}
          aria-pressed={value === "online"}
          className={buttonClass(value === "online")}
        >
          Online
        </button>
      )}
    </div>
  );
}
