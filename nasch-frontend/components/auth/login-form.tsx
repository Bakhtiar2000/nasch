"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Field } from "@/components/ui/field";
import { loginSchema, type LoginInput } from "@/lib/auth.schema";
import { safeNext } from "@/lib/safe-next";
import { useAppDispatch } from "@/lib/store/hooks";
import { useLoginMutation } from "@/lib/store/auth-api";
import { signedIn } from "@/lib/store/auth-slice";
import { apiMessage, apiStatus } from "@/lib/store/base-api";
import { t } from "@/lib/messages";

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const [needsCode, setNeedsCode] = useState(false);
  // Phone lost: a one-time recovery code instead of the app's (D-98).
  const [useRecovery, setUseRecovery] = useState(false);
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const switchFactor = () => {
    setValue(useRecovery ? "recoveryCode" : "totpCode", "");
    setUseRecovery(!useRecovery);
  };

  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const res = await login({
        identifier: values.identifier,
        password: values.password,
        ...(useRecovery
          ? { recoveryCode: values.recoveryCode || undefined }
          : { totpCode: values.totpCode || undefined }),
      }).unwrap();
      dispatch(signedIn(res));
      const home = res.user.role === "CUSTOMER" ? "/" : "/admin";
      router.replace(safeNext(next, home));
    } catch (e) {
      if (apiStatus(e) === 422) {
        setNeedsCode(true);
        return;
      }
      // The server's wording is deliberately generic for bad credentials.
      setFormError(
        apiStatus(e) === undefined || apiStatus(e) === 0
          ? t.errors.network
          : apiMessage(e, t.errors.generic),
      );
    }
  });

  return (
    <form data-clarity-mask="true" onSubmit={onSubmit} noValidate className="space-y-5">
      <Field
        id="identifier"
        label={t.login.identifier}
        error={msg(errors.identifier?.message)}
      >
        <Input
          id="identifier"
          autoComplete="username"
          aria-invalid={!!errors.identifier}
          aria-describedby={errors.identifier ? "identifier-error" : undefined}
          {...register("identifier")}
        />
      </Field>
      <Field
        id="password"
        label={t.login.password}
        error={msg(errors.password?.message)}
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
      </Field>
      {needsCode && !useRecovery ? (
        <Field
          id="totpCode"
          label={t.login.totp}
          hint={t.login.totpHint}
          error={msg(errors.totpCode?.message)}
        >
          <Input
            id="totpCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            {...register("totpCode")}
          />
        </Field>
      ) : null}
      {needsCode && useRecovery ? (
        <Field
          id="recoveryCode"
          label={t.login.recovery}
          hint={t.login.recoveryHint}
          error={msg(errors.recoveryCode?.message)}
        >
          <Input
            id="recoveryCode"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            autoFocus
            {...register("recoveryCode")}
          />
        </Field>
      ) : null}
      {needsCode ? (
        <button
          type="button"
          className="text-sm text-burgundy underline-offset-4 hover:underline"
          onClick={switchFactor}
        >
          {useRecovery ? t.login.useApp : t.login.useRecovery}
        </button>
      ) : null}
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
        {t.login.submit}
      </Button>
      <p className="flex flex-col gap-3 text-sm sm:flex-row sm:justify-between">
        <Link className="text-burgundy hover:underline" href="/forgot-password">
          {t.login.forgot}
        </Link>
        <Link className="text-burgundy hover:underline" href="/register">
          {t.login.noAccount} {t.nav.register}
        </Link>
      </p>
    </form>
  );
}
