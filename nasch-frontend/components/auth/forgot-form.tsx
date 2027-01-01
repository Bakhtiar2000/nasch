"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Field } from "@/components/ui/field";
import {
  forgotSchema,
  resetSchema,
  type ForgotInput,
  type ResetInput,
} from "@/lib/auth.schema";
import {
  useForgotPasswordMutation,
  useResetPasswordMutation,
} from "@/lib/store/auth-api";
import { apiMessage } from "@/lib/store/base-api";
import { t } from "@/lib/messages";
import { useBotCheck } from "@/components/bot-check/use-bot-check";

export function ForgotForm() {
  const [identifier, setIdentifier] = useState<string>();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [forgot, { isLoading: sending }] = useForgotPasswordMutation();
  const [reset, { isLoading: resetting }] = useResetPasswordMutation();
  const bot = useBotCheck();

  const ask = useForm<ForgotInput>({ resolver: zodResolver(forgotSchema) });
  const set = useForm<ResetInput>({ resolver: zodResolver(resetSchema) });
  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  if (done)
    return (
      <p role="status" className="space-y-3">
        {t.forgot.done}{" "}
        <Link className="text-burgundy hover:underline" href="/login">
          {t.nav.signIn}
        </Link>
      </p>
    );

  if (!identifier)
    return (
      <form data-clarity-mask="true"
        noValidate
        className="space-y-5"
        onSubmit={ask.handleSubmit(async (v) => {
          setFormError(undefined);
          if (bot.blocker) {
            setFormError(bot.blocker);
            return;
          }
          try {
            await forgot({ ...v, botCheck: bot.token }).unwrap();
            setIdentifier(v.identifier);
            set.setValue("identifier", v.identifier);
          } catch (e) {
            setFormError(apiMessage(e, t.errors.generic));
            bot.reset();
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
        {bot.element}
        {formError ? (
          <p role="alert" className="text-sm text-burgundy">
            {formError}
          </p>
        ) : null}
        <Button
          type="submit"
          className="w-full"
          disabled={sending}
          loading={sending}
        >
          {t.forgot.send}
        </Button>
      </form>
    );

  const errs = set.formState.errors;
  return (
    <form data-clarity-mask="true"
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
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          {...set.register("newPassword")}
        />
      </Field>
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button
        type="submit"
        className="w-full"
        disabled={resetting}
        loading={resetting}
      >
        {t.forgot.reset}
      </Button>
    </form>
  );
}
