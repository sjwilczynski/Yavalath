import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost";
}

export default function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  const base =
    "px-5 py-2 rounded-lg font-semibold transition-colors " +
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-last)] " +
    "disabled:opacity-40 disabled:cursor-not-allowed";
  const variantClass =
    variant === "primary"
      ? "bg-cell text-table hover:bg-cell-edge"
      : "bg-transparent text-cell hover:bg-white/10";

  return (
    <button className={`${base} ${variantClass} ${className}`} {...props} />
  );
}
