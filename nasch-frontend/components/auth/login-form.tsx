"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { useLocale } from "@/components/locale-provider";
import { loginSchema, type LoginInput } from "@/lib/auth.schema";
import { localePath } from "@/lib/i18n";
import { safeNext } from "@/lib/safe-next";
import { useAppDispatch } from "@/lib/store/hooks";
import { useLoginMutation } from "@/lib/store/auth-api";
import { signedIn } from "@/lib/store/auth-slice";
import { apiMessage, apiStatus } from "@/lib/store/base-api";

export function LoginForm() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const [needsCode, setNeedsCode] = useState(false);
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const res = await login({
        ...values,
        totpCode: values.totpCode || undefined,
      }).unwrap();
      dispatch(signedIn(res));
      const home = res.user.role === "CUSTOMER" ? "/" : "/admin";
      router.replace(localePath(locale, safeNext(next, home)));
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
    <form onSubmit={onSubmit} noValidate className="space-y-5">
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
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
      </Field>
      {needsCode ? (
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
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? t.common.loading : t.login.submit}
      </Button>
      <p className="flex justify-between text-sm">
        <Link
          className="text-burgundy hover:underline"
          href={localePath(locale, "/forgot-password")}
        >
          {t.login.forgot}
        </Link>
        <Link
          className="text-burgundy hover:underline"
          href={localePath(locale, "/register")}
        >
          {t.login.noAccount} {t.nav.register}
        </Link>
      </p>
    </form>
  );
}
