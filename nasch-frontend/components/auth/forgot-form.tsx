"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { useLocale } from "@/components/locale-provider";
import {
  forgotSchema,
  resetSchema,
  type ForgotInput,
  type ResetInput,
} from "@/lib/auth.schema";
import { localePath } from "@/lib/i18n";
import {
  useForgotPasswordMutation,
  useResetPasswordMutation,
} from "@/lib/store/auth-api";
import { apiMessage } from "@/lib/store/base-api";

export function ForgotForm() {
  const { t, locale } = useLocale();
  const [identifier, setIdentifier] = useState<string>();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [forgot, { isLoading: sending }] = useForgotPasswordMutation();
  const [reset, { isLoading: resetting }] = useResetPasswordMutation();

  const ask = useForm<ForgotInput>({ resolver: zodResolver(forgotSchema) });
  const set = useForm<ResetInput>({ resolver: zodResolver(resetSchema) });
  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  if (done)
    return (
      <p role="status" className="space-y-3">
        {t.forgot.done}{" "}
        <Link
          className="text-burgundy hover:underline"
          href={localePath(locale, "/login")}
        >
          {t.nav.signIn}
        </Link>
      </p>
    );

  if (!identifier)
    return (
      <form
        noValidate
        className="space-y-5"
        onSubmit={ask.handleSubmit(async (v) => {
          setFormError(undefined);
          try {
            await forgot(v).unwrap();
            setIdentifier(v.identifier);
            set.setValue("identifier", v.identifier);
          } catch (e) {
            setFormError(apiMessage(e, t.errors.generic));
          }
        })}
      >
        <Field
          id="identifier"
          label={t.forgot.identifier}
          error={msg(ask.formState.errors.identifier?.message)}
        >
          <Input
            id="identifier"
            autoComplete="username"
            {...ask.register("identifier")}
          />
        </Field>
        {formError ? (
          <p role="alert" className="text-sm text-burgundy">
            {formError}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={sending}>
          {sending ? t.common.loading : t.forgot.send}
        </Button>
      </form>
    );

  const errs = set.formState.errors;
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={set.handleSubmit(async (v) => {
        setFormError(undefined);
        try {
          await reset(v).unwrap();
          setDone(true);
        } catch (e) {
          setFormError(apiMessage(e, t.errors.generic));
        }
      })}
    >
      <p role="status" className="text-sm text-cocoa/80">
        {t.forgot.sent}
      </p>
      <input type="hidden" {...set.register("identifier")} />
      <Field id="code" label={t.forgot.code} error={msg(errs.code?.message)}>
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          {...set.register("code")}
        />
      </Field>
      <Field
        id="newPassword"
        label={t.forgot.newPassword}
        error={msg(errs.newPassword?.message)}
      >
        <Input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          {...set.register("newPassword")}
        />
      </Field>
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={resetting}>
        {resetting ? t.common.loading : t.forgot.reset}
      </Button>
    </form>
  );
}
