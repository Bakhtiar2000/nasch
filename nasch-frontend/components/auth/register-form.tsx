"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Field } from "@/components/ui/field";
import {
  normalisePhone,
  registerSchema,
  type RegisterInput,
} from "@/lib/auth.schema";
import { useAppDispatch } from "@/lib/store/hooks";
import { useRegisterMutation } from "@/lib/store/auth-api";
import { signedIn } from "@/lib/store/auth-slice";
import { apiMessage, apiStatus } from "@/lib/store/base-api";
import { t } from "@/lib/messages";
import { useBotCheck } from "@/components/bot-check/use-bot-check";

export function RegisterForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [registerUser, { isLoading }] = useRegisterMutation();
  const [formError, setFormError] = useState<string>();
  // When sign-up asks for the texted code first (428), the API's own words,
  // which are the same whether or not the number already has an account.
  const [codeAsked, setCodeAsked] = useState<string>();
  const bot = useBotCheck();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  const onSubmit = handleSubmit(async (v) => {
    setFormError(undefined);
    if (bot.blocker) {
      setFormError(bot.blocker);
      return;
    }
    try {
      const res = await registerUser({
        fullName: v.fullName,
        phone: normalisePhone(v.phone) ?? v.phone,
        email: v.email || undefined,
        password: v.password,
        phoneCode: codeAsked ? v.phoneCode || undefined : undefined,
        botCheck: bot.token,
      }).unwrap();
      dispatch(signedIn(res));
      router.replace("/");
    } catch (e) {
      if (apiStatus(e) === 428) setCodeAsked(apiMessage(e, t.errors.generic));
      else setFormError(apiMessage(e, t.errors.generic));
      bot.reset();
    }
  });

  return (
    <form data-clarity-mask="true" onSubmit={onSubmit} noValidate className="space-y-5">
      <Field
        id="fullName"
        label={t.register.fullName}
        error={msg(errors.fullName?.message)}
      >
        <Input
          id="fullName"
          autoComplete="name"
          aria-invalid={!!errors.fullName}
          {...register("fullName")}
        />
      </Field>
      <Field
        id="phone"
        label={t.register.phone}
        error={msg(errors.phone?.message)}
      >
        <Input
          id="phone"
          inputMode="tel"
          autoComplete="tel"
          aria-invalid={!!errors.phone}
          {...register("phone")}
        />
      </Field>
      <Field
        id="email"
        label={t.register.email}
        error={msg(errors.email?.message)}
      >
        <Input
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={!!errors.email}
          {...register("email")}
        />
      </Field>
      <Field
        id="password"
        label={t.register.password}
        error={msg(errors.password?.message)}
      >
        <PasswordInput
          id="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
      </Field>
      {codeAsked ? (
        <>
          <p role="status" className="text-sm">
            {codeAsked}
          </p>
          <Field
            id="phoneCode"
            label={t.register.phoneCode}
            hint={t.register.phoneCodeHint}
            error={msg(errors.phoneCode?.message)}
          >
            <Input
              id="phoneCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              aria-invalid={!!errors.phoneCode}
              {...register("phoneCode")}
            />
          </Field>
        </>
      ) : null}
      {bot.element}
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button
        type="submit"
        className="w-full"
        disabled={isLoading}
        loading={isLoading}
      >
        {t.register.submit}
      </Button>
      <p className="text-sm">
        {t.register.haveAccount}{" "}
        <Link className="text-burgundy hover:underline" href="/login">
          {t.nav.signIn}
        </Link>
      </p>
    </form>
  );
}
