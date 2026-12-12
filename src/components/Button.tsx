import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";

const STYLES: Record<Variant, string> = {
  primary: "bg-text text-text-on-light hover:bg-text-muted",
  secondary: "border border-line-strong text-text hover:bg-raised",
  ghost: "text-text-muted hover:text-text hover:bg-raised",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium transition-colors duration-150 disabled:cursor-default disabled:opacity-40 ${
        size === "sm" ? "h-11 px-3 text-xs lg:h-8" : "h-11 px-4 text-base lg:h-9 lg:text-xs"
      } ${STYLES[variant]} ${className}`}
    />
  );
}
