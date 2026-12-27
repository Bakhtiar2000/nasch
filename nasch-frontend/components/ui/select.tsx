import * as React from "react";
import { cn } from "@/lib/utils";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "h-11 w-full rounded-xl border border-biscuit bg-ivory px-3.5 text-base text-cocoa transition-[border-color] duration-300 hover:border-cocoa/30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-burgundy disabled:opacity-60",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
