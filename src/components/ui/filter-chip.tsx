import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * FilterChip — botão de alternância estilo chip/tag.
 * Altura visual 32-36px com área de toque de 44px via padding invisível.
 * Usar `aria-pressed` para indicar estado ativo.
 */
type FilterChipProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
};

export function FilterChip({ active = false, className, children, ...props }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        // área de toque 44px via padding vertical invisível
        "inline-flex items-center justify-center",
        "py-[calc((2.75rem-2rem)/2)] md:py-[calc((2.25rem-1.75rem)/2)]",
        "px-3",
        // visual do chip: altura efetiva ~32px
        "rounded-full border text-xs font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50",
        active
          ? "border-primary bg-primary/15 text-primary"
          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
