"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useUploadImageMutation } from "@/lib/store/admin-api";
import { Spinner } from "@/components/ui/spinner";

/** One image to the public media bucket (the API checks its bytes); hands back the address. */
export function ImageUpload({
  label,
  onUploaded,
}: {
  label: string;
  onUploaded: (url: string) => void;
}) {
  const id = useId();
  const [upload, { isLoading }] = useUploadImageMutation();
  return (
    <div className="space-y-1">
      <Button asChild size="sm" variant="outline">
        <label
          htmlFor={id}
          aria-busy={isLoading || undefined}
          className="cursor-pointer"
        >
          {isLoading ? <Spinner /> : null}
          {label}
        </label>
      </Button>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        disabled={isLoading}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onUploaded((await upload(file).unwrap()).url);
          } catch {
            // The notice says why (D-110).
          }
        }}
      />
    </div>
  );
}
