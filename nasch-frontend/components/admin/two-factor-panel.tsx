"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { t } from "@/lib/messages";
import type { SessionUser } from "@/lib/permissions";
import {
  useBeginTwoFactorMutation,
  useConfirmTwoFactorMutation,
  useDisableTwoFactorMutation,
  useRegenerateRecoveryCodesMutation,
  useTwoFactorStatusQuery,
} from "@/lib/store/auth-api";
import { userLoaded } from "@/lib/store/auth-slice";
import { apiMessage } from "@/lib/store/base-api";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import {
  codeDigits,
  formatSetupKey,
  isOtpauthUrl,
  recoveryCodesText,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
  type TwoFactorCodeInput,
  type TwoFactorDisableInput,
} from "@/lib/two-factor.schema";

type Notice = { ok: boolean; text: string } | null;

const errorText = (k?: string) =>
  k ? (t.errors[k as keyof typeof t.errors] ?? t.errors.generic) : undefined;

/**
 * Staff two-factor sign-in (security review 2026-12-29): the API had the
 * endpoints but nothing called them, so nobody could turn it on, and the
 * "require two-factor for the team" setting could not be used. The setup key
 * lives only in this component's state until it is confirmed.
 */
export function TwoFactorPanel() {
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();
  const [notice, setNotice] = useState<Notice>(null);
  // Recovery codes live only here, only until "I have saved them" (D-98).
  const [codes, setCodes] = useState<string[] | null>(null);
  if (!user) return null;

  const changed = (on: boolean) => {
    dispatch(userLoaded({ ...user, twoFactorEnabled: on }));
    setNotice({
      ok: true,
      text: on ? t.twoFactor.turnedOn : t.twoFactor.turnedOff,
    });
  };
  const account = user.email ?? user.fullName;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold">
          {t.twoFactor.title}
        </h1>
        <Badge tone={user.twoFactorEnabled ? "good" : "warn"}>
          {user.twoFactorEnabled ? t.twoFactor.on : t.twoFactor.off}
        </Badge>
      </div>
      <p className="text-cocoa/80">{t.twoFactor.intro}</p>
      {notice ? (
        <p
          role={notice.ok ? "status" : "alert"}
          className={notice.ok ? "text-sm" : "text-sm text-burgundy"}
        >
          {notice.text}
        </p>
      ) : null}
      {codes ? (
        <RecoveryCodes
          codes={codes}
          account={account}
          onSaved={() => setCodes(null)}
        />
      ) : user.twoFactorEnabled ? (
        <>
          <Disable onDone={() => changed(false)} onError={setNotice} />
          <NewCodes onDone={setCodes} onError={setNotice} />
        </>
      ) : (
        <Enrol
          user={user}
          onDone={(fresh) => {
            setCodes(fresh);
            changed(true);
          }}
          onError={setNotice}
        />
      )}
    </div>
  );
}

function Enrol({
  user,
  onDone,
  onError,
}: {
  user: SessionUser;
  onDone: (recoveryCodes: string[]) => void;
  onError: (n: Notice) => void;
}) {
  const [begin, { isLoading: starting }] = useBeginTwoFactorMutation();
  const [confirm, { isLoading: confirming }] = useConfirmTwoFactorMutation();
  const [setup, setSetup] = useState<{ secret: string; url: string } | null>(
    null,
  );
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TwoFactorCodeInput>({
    resolver: zodResolver(twoFactorCodeSchema),
  });

  const start = async () => {
    onError(null);
    try {
      const r = await begin().unwrap();
      setSetup({ secret: r.secret, url: r.otpauthUrl });
    } catch (e) {
      onError({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  };

  const onSubmit = handleSubmit(async ({ code }) => {
    onError(null);
    try {
      const { recoveryCodes } = await confirm({ code }).unwrap();
      setSetup(null);
      onDone(recoveryCodes);
    } catch (e) {
      onError({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  });

  if (!setup)
    return (
      <Button onClick={() => void start()} disabled={starting}>
        {t.twoFactor.start}
      </Button>
    );

  return (
    <div className="space-y-5 rounded-lg border border-biscuit bg-ivory p-5">
      <p>{t.twoFactor.step1}</p>
      <div>
        <p className="text-sm font-medium">{t.twoFactor.setupKey}</p>
        <code
          className="mt-1 block select-all break-all rounded-md bg-cream px-3 py-2 font-mono text-lg tracking-wider"
          aria-label={`${t.twoFactor.setupKey} for ${user.email ?? user.fullName}`}
        >
          {formatSetupKey(setup.secret)}
        </code>
        {isOtpauthUrl(setup.url) ? (
          <a
            href={setup.url}
            className="mt-2 inline-block text-sm text-burgundy underline-offset-4 hover:underline"
          >
            {t.twoFactor.openInApp}
          </a>
        ) : null}
        <p className="mt-2 text-sm text-cocoa/70">{t.twoFactor.keyWarning}</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <p>{t.twoFactor.step2}</p>
        <Field
          id="totp-confirm"
          label={t.twoFactor.code}
          error={errorText(errors.code?.message)}
        >
          <Input
            id="totp-confirm"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-invalid={!!errors.code}
            aria-describedby={errors.code ? "totp-confirm-error" : undefined}
            {...register("code", { setValueAs: codeDigits })}
          />
        </Field>
        <Button type="submit" disabled={confirming}>
          {t.twoFactor.confirm}
        </Button>
      </form>
    </div>
  );
}

function Disable({
  onDone,
  onError,
}: {
  onDone: () => void;
  onError: (n: Notice) => void;
}) {
  const [disable, { isLoading }] = useDisableTwoFactorMutation();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TwoFactorDisableInput>({
    resolver: zodResolver(twoFactorDisableSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    onError(null);
    try {
      await disable(values).unwrap();
      reset();
      onDone();
    } catch (e) {
      onError({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  });

  return (
    <div className="space-y-4">
      <p>{t.twoFactor.onBody}</p>
      <CodesLeft />
      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
        aria-labelledby="totp-off"
      >
        <h2 id="totp-off" className="text-lg font-semibold">
          {t.twoFactor.disableTitle}
        </h2>
        <p className="text-sm text-cocoa/80">{t.twoFactor.disableBody}</p>
        <Field
          id="totp-password"
          label={t.twoFactor.password}
          error={errorText(errors.password?.message)}
        >
          <PasswordInput
            id="totp-password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password ? "totp-password-error" : undefined
            }
            {...register("password")}
          />
        </Field>
        <Field
          id="totp-disable-code"
          label={t.twoFactor.disableCode}
          error={errorText(errors.code?.message)}
        >
          <Input
            id="totp-disable-code"
            autoComplete="one-time-code"
            spellCheck={false}
            aria-invalid={!!errors.code}
            aria-describedby={
              errors.code ? "totp-disable-code-error" : undefined
            }
            {...register("code", { setValueAs: factorValue })}
          />
        </Field>
        <Button type="submit" variant="outline" disabled={isLoading}>
          {t.twoFactor.disable}
        </Button>
      </form>
    </div>
  );
}

/** Six digits from the app lose their spaces; a recovery code keeps its own. */
const factorValue = (v: unknown): string => {
  const digits = codeDigits(v);
  return /^\d+$/.test(digits) ? digits : typeof v === "string" ? v.trim() : "";
};

function CodesLeft() {
  const { data } = useTwoFactorStatusQuery();
  if (!data?.enabled) return null;
  return (
    <p className="text-sm text-cocoa/80">
      {t.twoFactor.recoveryLeft(data.recoveryCodesLeft)}{" "}
      {data.recoveryCodesLeft <= 3 ? (
        <span className="text-burgundy">{t.twoFactor.recoveryLow}</span>
      ) : null}
    </p>
  );
}

/** Shown once, right after they are made. Copy or download, then gone. */
function RecoveryCodes({
  codes,
  account,
  onSaved,
}: {
  codes: string[];
  account: string;
  onSaved: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const text = recoveryCodesText(codes, account);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "nasch-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-labelledby="recovery-title"
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
    >
      <h2 id="recovery-title" className="text-lg font-semibold">
        {t.twoFactor.recoveryTitle}
      </h2>
      <p className="text-sm text-cocoa/80">{t.twoFactor.recoveryIntro}</p>
      <ol className="grid grid-cols-1 gap-2 font-mono text-base tracking-wider sm:grid-cols-2">
        {codes.map((c) => (
          <li key={c} className="select-all rounded-md bg-cream px-3 py-1.5">
            {c}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => void copy()}>
          {t.twoFactor.copy}
        </Button>
        <Button variant="outline" onClick={download}>
          {t.twoFactor.download}
        </Button>
        <Button onClick={onSaved}>{t.twoFactor.saved}</Button>
        {copied ? (
          <span role="status" className="text-sm">
            {t.twoFactor.copied}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function NewCodes({
  onDone,
  onError,
}: {
  onDone: (codes: string[]) => void;
  onError: (n: Notice) => void;
}) {
  const [regenerate, { isLoading }] = useRegenerateRecoveryCodesMutation();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TwoFactorDisableInput>({
    resolver: zodResolver(twoFactorDisableSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    onError(null);
    try {
      const { recoveryCodes } = await regenerate(values).unwrap();
      reset();
      onDone(recoveryCodes);
    } catch (e) {
      onError({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
      aria-labelledby="recovery-new"
    >
      <h2 id="recovery-new" className="text-lg font-semibold">
        {t.twoFactor.newCodesTitle}
      </h2>
      <p className="text-sm text-cocoa/80">{t.twoFactor.newCodesBody}</p>
      <Field
        id="recovery-password"
        label={t.twoFactor.password}
        error={errorText(errors.password?.message)}
      >
        <PasswordInput
          id="recovery-password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          aria-describedby={
            errors.password ? "recovery-password-error" : undefined
          }
          {...register("password")}
        />
      </Field>
      <Field
        id="recovery-code"
        label={t.twoFactor.code}
        error={errorText(errors.code?.message)}
      >
        <Input
          id="recovery-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={!!errors.code}
          aria-describedby={errors.code ? "recovery-code-error" : undefined}
          {...register("code", { setValueAs: factorValue })}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={isLoading}>
        {t.twoFactor.newCodes}
      </Button>
    </form>
  );
}
