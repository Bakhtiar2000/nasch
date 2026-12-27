import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const button = cva(
  "inline-flex select-none items-center justify-center gap-2 rounded-full text-sm font-medium tracking-wide transition-[background-color,color,box-shadow,transform,border-color] duration-300 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "btn-fx bg-cocoa text-ivory shadow-soft hover:-translate-y-px hover:bg-burgundy hover:shadow-lift",
        outline:
          "border border-biscuit bg-transparent text-cocoa hover:-translate-y-px hover:border-cocoa/40 hover:bg-biscuit/25",
        ghost: "text-cocoa hover:bg-biscuit/30",
        link: "rounded-none text-burgundy underline-offset-4 hover:underline active:scale-100",
        /** On dark (cocoa) sections. */
        light:
          "btn-fx bg-ivory text-cocoa shadow-soft hover:-translate-y-px hover:bg-cream hover:shadow-lift",
        /** Outline on dark (cocoa) sections. */
        "outline-light":
          "border border-ivory/40 text-ivory hover:-translate-y-px hover:border-ivory hover:bg-ivory/10",
      },
      size: {
        md: "h-11 px-6",
        sm: "h-9 px-4",
        lg: "h-12 px-8 text-[0.95rem]",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ComponentProps<"button">, VariantProps<typeof button> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={cn(button({ variant, size }), className)} {...props} />
  );
}
