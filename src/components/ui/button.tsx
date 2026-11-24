import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Escala de tamanhos mobile-first.
 * No mobile (< 768px): todos os controles têm ≥ 44px de área de toque.
 * No desktop (≥ 768px): alturas visuais menores, sem `min-h` remendado.
 *
 * Os tokens de altura são definidos em styles.css:
 *   :root          → mobile  (44 / 44 / 52 px)
 *   @media md      → desktop (36 / 40 / 44 px)
 */
const buttonVariants = cva(
  // base: sem whitespace-nowrap global; truncate dentro do label evita overflow
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive:
          "bg-destructive-solid text-destructive-foreground shadow-sm hover:bg-destructive-solid/90",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // md é o default: 44px mobile, 40px desktop
        default: "h-[var(--control-h-md)] px-4",
        // sm: 44px mobile, 36px desktop
        sm: "h-[var(--control-h-sm)] px-3 text-xs",
        // lg: 52px mobile, 44px desktop
        lg: "h-[var(--control-h-lg)] px-8",
        // icon quadrado: 44px mobile, 36px desktop
        icon: "h-[var(--control-h-icon)] w-[var(--control-h-icon)]",
        // icon menor: 44px mobile (padding invisível), 32px desktop
        "icon-sm": "h-[var(--control-h-sm)] w-[var(--control-h-sm)] md:h-8 md:w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
