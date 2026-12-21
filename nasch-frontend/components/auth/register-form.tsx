"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { useLocale } from "@/components/locale-provider";
import {
  normalisePhone,
  registerSchema,
  type RegisterInput,
} from "@/lib/auth.schema";
import { localePath } from "@/lib/i18n";
import { useAppDispatch } from "@/lib/store/hooks";
import { useRegisterMutation } from "@/lib/store/auth-api";
import { signedIn } from "@/lib/store/auth-slice";
import { apiMessage } from "@/lib/store/base-api";

export function RegisterForm() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [registerUser, { isLoading }] = useRegisterMutation();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const msg = (k?: string) =>
    k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

  const onSubmit = handleSubmit(async (v) => {
    setFormError(undefined);
    try {
      const res = await registerUser({
        fullName: v.fullName,
        phone: normalisePhone(v.phone) ?? v.phone,
        email: v.email || undefined,
        password: v.password,
      }).unwrap();
      dispatch(signedIn(res));
      router.replace(localePath(locale, "/"));
    } catch (e) {
      setFormError(apiMessage(e, t.errors.generic));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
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
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
      </Field>
      {formError ? (
        <p role="alert" className="text-sm text-burgundy">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? t.common.loading : t.register.submit}
      </Button>
      <p className="text-sm">
        {t.register.haveAccount}{" "}
        <Link
          className="text-burgundy hover:underline"
          href={localePath(locale, "/login")}
        >
          {t.nav.signIn}
        </Link>
      </p>
    </form>
  );
}
