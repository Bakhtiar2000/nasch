"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { t } from "@/lib/messages";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/**
 * A password field with a show/hide button on its right. The ref reaches the
 * <input>, so react-hook-form's `register` works exactly as on `Input`.
 * The button stays keyboard-focusable and announces its state with `aria-pressed`.
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, Props>(
  ({ className, disabled, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const label = visible ? t.common.hidePassword : t.common.showPassword;
    const Icon = visible ? EyeOff : Eye;

    return (
      <div className="relative w-full">
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          disabled={disabled}
          // Edge draws its own reveal eye; ours replaces it everywhere.
          className={cn(
            "pe-11 [&::-ms-clear]:hidden [&::-ms-reveal]:hidden",
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          disabled={disabled}
          aria-label={label}
          aria-pressed={visible}
          title={label}
          className="absolute inset-y-0 inset-e-0 flex w-11 items-center justify-center rounded-e-xl text-cocoa/60 transition-colors hover:text-cocoa focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-burgundy disabled:pointer-events-none disabled:opacity-40"
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";
