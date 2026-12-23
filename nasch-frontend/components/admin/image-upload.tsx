"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useUploadImageMutation } from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";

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
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <Button asChild size="sm" variant="outline">
        <label htmlFor={id} className="cursor-pointer">
          {isLoading ? "Uploading…" : label}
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
          setProblem(null);
          try {
            onUploaded((await upload(file).unwrap()).url);
          } catch (err) {
            setProblem(apiMessage(err, `Could not upload ${file.name}`));
          }
        }}
      />
      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
