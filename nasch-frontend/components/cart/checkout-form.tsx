"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ProductImage } from "@/components/catalogue/product-image";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { track } from "@/lib/analytics/client";
import { forwardPurchase } from "@/lib/analytics/vendors";
import { checkoutKey, finishCheckout, rememberOrder } from "@/lib/cart/token";
import {
  EMPTY_GIFT,
  GIFT_MESSAGE_MAX,
  checkoutSchema,
  toCheckoutBody,
  type CheckoutValues,
} from "@/lib/checkout.schema";
import { formatMoney } from "@/lib/format";
import {
  REFERRAL_KEY,
  forgetUsedReferral,
  storedReferral,
} from "@/lib/referral";
import { apiMessage, apiStatus } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import { useBotCheck } from "@/components/bot-check/use-bot-check";
import {
  useCartQuery,
  useDistrictsQuery,
  useDivisionsQuery,
  usePlaceOrderMutation,
  useQuoteMutation,
  useThanasQuery,
} from "@/lib/store/shop-api";
import { t } from "@/lib/messages";
import { Loading } from "@/components/ui/loading";

export function CheckoutForm() {
  const router = useRouter();
  const { user, status } = useAppSelector((s) => s.auth);
  const cart = useCartQuery(
    { who: user?.id ?? "guest" },
    { skip: status === "loading" },
  );
  const [quote, quoteState] = useQuoteMutation();
  const [place, placing] = usePlaceOrderMutation();
  const [formError, setFormError] = useState<string | null>(null);
  // D-93: a guest checkout passes the bot check; a signed-in one does not need it.
  const bot = useBotCheck({ enabled: status !== "loading" && !user });
  // M-64 (D-96): a risky cash order asks for the code texted to its phone.
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      divisionId: "",
      districtId: "",
      thanaId: "",
      line1: "",
      area: "",
      landmark: "",
      postalCode: "",
      couponCode: "",
      deliveryDate: "",
      notes: "",
      ...EMPTY_GIFT,
    },
  });

  // Prefill once from the account.
  const prefilled = useRef(false);
  const shippingTracked = useRef(false);
  useEffect(() => {
    if (!user || prefilled.current) return;
    prefilled.current = true;
    if (!getValues("customerName")) setValue("customerName", user.fullName);
    if (!getValues("customerPhone") && user.phone)
      setValue("customerPhone", user.phone.replace(/^\+88/, ""));
    if (!getValues("customerEmail") && user.email)
      setValue("customerEmail", user.email);
  }, [user, getValues, setValue]);

  // A code from a friend's referral link (D-105), unless one was typed.
  useEffect(() => {
    if (getValues("couponCode")) return;
    let code: string | null = null;
    try {
      code = storedReferral(localStorage.getItem(REFERRAL_KEY), Date.now());
    } catch {
      return;
    }
    if (code) setValue("couponCode", code);
  }, [getValues, setValue]);

  const divisionId = useWatch({ control, name: "divisionId" });
  const districtId = useWatch({ control, name: "districtId" });
  const thanaId = useWatch({ control, name: "thanaId" });
  const isGift = useWatch({ control, name: "isGift" });
  const giftMessage = useWatch({ control, name: "giftMessage" });
  const divisions = useDivisionsQuery();
  const districts = useDistrictsQuery(divisionId, { skip: !divisionId });
  const thanas = useThanasQuery(districtId, { skip: !districtId });

  const requote = (couponCode?: string) => {
    if (!thanaId) return;
    void quote({ thanaId, couponCode: couponCode || undefined });
  };
  // Delivery depends on the area (and the basket): ask the server, never compute here.
  useEffect(() => {
    if (!thanaId) return;
    if (!shippingTracked.current) {
      shippingTracked.current = true;
      track("add_shipping_info");
    }
    void quote({
      thanaId,
      couponCode: getValues("couponCode") || undefined,
    });
  }, [thanaId, cart.data?.subtotal, quote, getValues]);

  if (status === "loading" || cart.isLoading) return <Loading />;
  if (!cart.data || cart.data.lines.length === 0)
    return (
      <div className="space-y-4">
        <p>{t.checkout.emptyBasket}</p>
        <Button asChild variant="outline">
          <Link href="/shop">{t.cart.keepShopping}</Link>
        </Button>
      </div>
    );
  if (!cart.data.canCheckout)
    return (
      <div className="space-y-4">
        <p role="alert" className="text-burgundy">
          {t.cart.reviewFirst}
        </p>
        <Button asChild variant="outline">
          <Link href="/cart">{t.cart.viewBasket}</Link>
        </Button>
      </div>
    );

  const q = quoteState.data;
  const err = (k: keyof CheckoutValues) => {
    const m = errors[k]?.message;
    return m ? ((t.errors as Record<string, string>)[m] ?? m) : undefined;
  };

  const send = async (values: CheckoutValues, resend: boolean) => {
    setFormError(null);
    // A code belongs to the number it was sent to.
    const asked = codeFor !== null && codeFor === values.customerPhone;
    const phoneCode = asked && !resend ? code.trim() : "";
    if (asked && !resend && !/^\d{6}$/.test(phoneCode)) {
      setFormError(t.checkout.phoneCodeNeeded);
      return;
    }
    if (bot.blocker) {
      setFormError(bot.blocker);
      return;
    }
    track("add_payment_info");
    const lines = (cart.data?.lines ?? []).map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
    }));
    try {
      const order = await place({
        body: {
          ...toCheckoutBody(values),
          ...(phoneCode ? { phoneCode } : {}),
        },
        key: checkoutKey(),
        botCheck: bot.token,
      }).unwrap();
      finishCheckout();
      forgetUsedReferral(values.couponCode);
      // Consented third-party tags only; our own purchase event is the server's.
      forwardPurchase(order, lines);
      rememberOrder({
        number: order.orderNumber,
        phone: order.customerPhone.replace(/^\+88/, ""),
      });
      router.push(`/order/${order.orderNumber}`);
    } catch (e) {
      if (apiStatus(e) === 428) {
        setCodeFor(values.customerPhone);
        setCode("");
      }
      setFormError(apiMessage(e, t.errors.generic));
      bot.reset();
    }
  };
  const submit = handleSubmit((v) => send(v, false));
  const resendCode = handleSubmit((v) => send(v, true));

  return (
    <form data-clarity-mask="true"
      onSubmit={submit}
      noValidate
      className="grid gap-8 lg:grid-cols-[1fr_22rem]"
    >
      <div className="space-y-8">
        {!user && status !== "authenticated" ? (
          <p className="text-sm">
            {t.checkout.signInHint}{" "}
            <Link
              href={`/login?next=${encodeURIComponent("/checkout")}`}
              className="font-medium text-burgundy underline"
            >
              {t.nav.signIn}
            </Link>
          </p>
        ) : null}

        <section className="space-y-4" aria-labelledby="contact">
          <h2 id="contact" className="text-lg font-medium">
            {t.checkout.contact}
          </h2>
          <Field id="name" label={t.checkout.name} error={err("customerName")}>
            <Input
              id="name"
              autoComplete="name"
              {...register("customerName")}
              aria-invalid={!!errors.customerName}
            />
          </Field>
          <Field
            id="phone"
            label={t.checkout.phone}
            hint={t.checkout.phoneHint}
            error={err("customerPhone")}
          >
            <Input
              id="phone"
              inputMode="tel"
              autoComplete="tel"
              {...register("customerPhone")}
              aria-invalid={!!errors.customerPhone}
            />
          </Field>
          <Field
            id="email"
            label={t.checkout.email}
            error={err("customerEmail")}
          >
            <Input
              id="email"
              type="email"
              autoComplete="email"
              {...register("customerEmail")}
              aria-invalid={!!errors.customerEmail}
            />
          </Field>
        </section>

        <section className="space-y-4" aria-labelledby="addr">
          <h2 id="addr" className="text-lg font-medium">
            {t.checkout.delivery}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              id="division"
              label={t.checkout.division}
              error={err("divisionId")}
            >
              <Select
                id="division"
                {...register("divisionId", {
                  onChange: () => {
                    setValue("districtId", "");
                    setValue("thanaId", "");
                  },
                })}
              >
                <option value="">{t.checkout.choose}</option>
                {divisions.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id="district"
              label={t.checkout.district}
              error={err("districtId")}
            >
              <Select
                id="district"
                disabled={!divisionId}
                {...register("districtId", {
                  onChange: () => setValue("thanaId", ""),
                })}
              >
                <option value="">{t.checkout.choose}</option>
                {districts.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="thana" label={t.checkout.thana} error={err("thanaId")}>
              <Select
                id="thana"
                disabled={!districtId}
                {...register("thanaId")}
              >
                <option value="">{t.checkout.choose}</option>
                {thanas.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id="line1" label={t.checkout.line1} error={err("line1")}>
            <Input
              id="line1"
              autoComplete="street-address"
              {...register("line1")}
              aria-invalid={!!errors.line1}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="area" label={t.checkout.area}>
              <Input id="area" {...register("area")} />
            </Field>
            <Field id="landmark" label={t.checkout.landmark}>
              <Input id="landmark" {...register("landmark")} />
            </Field>
            <Field
              id="postal"
              label={t.checkout.postalCode}
              error={err("postalCode")}
            >
              <Input
                id="postal"
                inputMode="numeric"
                autoComplete="postal-code"
                {...register("postalCode")}
                aria-invalid={!!errors.postalCode}
              />
            </Field>
          </div>
          <Field id="notes" label={t.checkout.notes}>
            <Textarea id="notes" rows={2} {...register("notes")} />
          </Field>
        </section>

        <section className="space-y-4" aria-labelledby="gift">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-cocoa"
              {...register("isGift")}
            />
            <span>
              <span id="gift" className="text-lg font-medium">
                {t.checkout.gift}
              </span>
              <span className="block text-sm text-cocoa/70">
                {t.checkout.giftHint}
              </span>
            </span>
          </label>
          {isGift ? (
            <div className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="recipientName"
                  label={t.checkout.recipientName}
                  error={err("recipientName")}
                >
                  <Input
                    id="recipientName"
                    {...register("recipientName")}
                    aria-invalid={!!errors.recipientName}
                  />
                </Field>
                <Field
                  id="recipientPhone"
                  label={t.checkout.recipientPhone}
                  error={err("recipientPhone")}
                >
                  <Input
                    id="recipientPhone"
                    inputMode="tel"
                    {...register("recipientPhone")}
                    aria-invalid={!!errors.recipientPhone}
                  />
                </Field>
              </div>
              <Field
                id="giftMessage"
                label={t.checkout.giftMessage}
                hint={`${giftMessage.length}/${GIFT_MESSAGE_MAX}`}
                error={err("giftMessage")}
              >
                <Textarea
                  id="giftMessage"
                  rows={3}
                  maxLength={GIFT_MESSAGE_MAX}
                  {...register("giftMessage")}
                />
              </Field>
              <Field
                id="giftFrom"
                label={t.checkout.giftFrom}
                hint={t.checkout.giftFromHint}
              >
                <Input id="giftFrom" {...register("giftFrom")} />
              </Field>
              <p className="text-sm text-cocoa/80">{t.checkout.giftCod}</p>
            </div>
          ) : null}
        </section>

        {q?.needsDeliveryDate ? (
          <section className="space-y-2" aria-labelledby="when">
            <h2 id="when" className="text-lg font-medium">
              {t.checkout.deliveryDate}
            </h2>
            {q.deliveryDates.length ? (
              <Field
                id="ddate"
                label={t.checkout.deliveryDate}
                hint={t.checkout.deliveryDateHint}
                error={err("deliveryDate")}
              >
                <Select id="ddate" {...register("deliveryDate")}>
                  <option value="">{t.checkout.choose}</option>
                  {q.deliveryDates.map((d) => (
                    <option key={d} value={d}>
                      {new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      })}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p role="alert" className="text-sm text-burgundy">
                {t.checkout.noDates}
              </p>
            )}
          </section>
        ) : null}

        <section className="space-y-2" aria-labelledby="pay">
          <h2 id="pay" className="text-lg font-medium">
            {t.checkout.payment}
          </h2>
          <label className="flex items-start gap-3 rounded-md border border-cocoa p-4">
            <input type="radio" checked readOnly className="mt-1" />
            <span>
              <span className="block font-medium">{t.checkout.cod}</span>
              <span className="text-sm text-cocoa/70">
                {t.checkout.codHint}
              </span>
            </span>
          </label>
        </section>
      </div>

      <aside
        className="h-fit space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
        aria-labelledby="sum"
      >
        <h2 id="sum" className="text-lg font-medium">
          {t.checkout.summary}
        </h2>
        <ul className="space-y-3">
          {cart.data.lines.map((l) => (
            <li key={l.variantId} className="flex gap-3 text-sm">
              <ProductImage
                src={l.imageUrl}
                alt=""
                sizes="48px"
                className="size-12 shrink-0 rounded"
              />
              <span className="min-w-0 flex-1">
                {l.name}
                {l.variantLabel ? (
                  <span className="text-cocoa/70"> · {l.variantLabel}</span>
                ) : null}
                <span className="block text-cocoa/70">× {l.quantity}</span>
              </span>
              <span>{formatMoney(l.lineTotal)}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-end gap-2">
          <Field id="coupon" label={t.checkout.coupon}>
            <Input
              id="coupon"
              {...register("couponCode")}
              className="uppercase"
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            disabled={!thanaId || quoteState.isLoading}
            onClick={() => requote(getValues("couponCode"))}
          >
            {t.checkout.apply}
          </Button>
        </div>
        {q?.coupon ? (
          <p
            role="status"
            className={q.coupon.applied ? "text-sm" : "text-sm text-burgundy"}
          >
            {q.coupon.applied ? t.checkout.couponApplied : q.coupon.message}
          </p>
        ) : null}

        <dl className="space-y-1 border-t border-biscuit pt-3 text-sm">
          <div className="flex justify-between">
            <dt>{t.checkout.subtotal}</dt>
            <dd>{formatMoney(q?.subtotal ?? cart.data.subtotal)}</dd>
          </div>
          {q && Number(q.discountTotal) > 0 ? (
            <div className="flex justify-between">
              <dt>{t.checkout.discount}</dt>
              <dd>−{formatMoney(q.discountTotal)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>{t.checkout.deliveryFee}</dt>
            <dd>
              {q
                ? Number(q.deliveryFee) === 0
                  ? t.checkout.free
                  : formatMoney(q.deliveryFee)
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between border-t border-biscuit pt-2 text-base font-semibold">
            <dt>{t.checkout.total}</dt>
            <dd>{q ? formatMoney(q.total) : "—"}</dd>
          </div>
        </dl>
        {!thanaId ? (
          <p className="text-sm text-cocoa/70">{t.checkout.chooseAreaFirst}</p>
        ) : null}
        {quoteState.isError ? (
          <p role="alert" className="text-sm text-burgundy">
            {apiMessage(quoteState.error, t.checkout.unavailable)}
          </p>
        ) : null}
        {codeFor ? (
          <div className="space-y-2">
            <Field
              id="phoneCode"
              label={t.checkout.phoneCode}
              hint={t.checkout.phoneCodeHint.replace("{phone}", codeFor)}
            >
              <Input
                id="phoneCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={placing.isLoading}
              onClick={() => void resendCode()}
            >
              {t.checkout.resendCode}
            </Button>
          </div>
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
          disabled={placing.isLoading || !q || quoteState.isError}
          loading={placing.isLoading}
        >
          {t.checkout.place}
        </Button>
      </aside>
    </form>
  );
}
