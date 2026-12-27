import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-11 w-full rounded-xl border border-biscuit bg-ivory px-3.5 text-base text-cocoa transition-[border-color,box-shadow] duration-300 placeholder:text-cocoa/50 hover:border-cocoa/30 focus-visible:shadow-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-burgundy aria-invalid:border-burgundy",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
