import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "min-h-24 w-full rounded-xl border border-biscuit bg-ivory px-3.5 py-2.5 text-base text-cocoa transition-[border-color] duration-300 hover:border-cocoa/30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-burgundy",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
