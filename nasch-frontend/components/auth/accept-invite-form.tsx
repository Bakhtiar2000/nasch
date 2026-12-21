"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { useLocale } from "@/components/locale-provider";
import { acceptInviteSchema, type AcceptInviteInput } from "@/lib/auth.schema";
import { localePath } from "@/lib/i18n";
import { useAcceptInviteMutation } from "@/lib/store/auth-api";
import { apiMessage } from "@/lib/store/base-api";

export function AcceptInviteForm() {
  const { t, locale } = useLocale();
  const token = useSearchParams().get("token");
  const [accept, { isLoading }] = useAcceptInviteMutation();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AcceptInviteInput>({ resolver: zodResolver(acceptInviteSchema) });
  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  if (!token)
    return (
      <p role="alert" className="text-burgundy">
        {t.invite.missing}
      </p>
    );
  if (done)
    return (
      <p role="status">
        {t.invite.done}{" "}
        <Link
          className="text-burgundy hover:underline"
          href={localePath(locale, "/login")}
        >
          {t.nav.signIn}
        </Link>
      </p>
    );

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit(async (v) => {
        setFormError(undefined);
        try {
          await accept({ token, password: v.password }).unwrap();
          setDone(true);
        } catch (e) {
          setFormError(apiMessage(e, t.errors.generic));
        }
      })}
    >
      <Field
        id="password"
        label={t.invite.password}
        error={msg(errors.password?.message)}
      >
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          {...register("password")}
        />
      </Field>
      <Field
        id="confirm"
        label={t.invite.confirm}
        error={msg(errors.confirm?.message)}
      >
        <Input
          id="confirm"
          type="password"
          autoComplete="new-password"
          {...register("confirm")}
        />
      </Field>
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? t.common.loading : t.invite.submit}
      </Button>
    </form>
  );
}
