"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ProductImage } from "@/components/catalogue/product-image";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { track } from "@/lib/analytics/client";
import { forwardPurchase } from "@/lib/analytics/vendors";
import { checkoutKey, finishCheckout, rememberOrder } from "@/lib/cart/token";
import {
  checkoutSchema,
  toCheckoutBody,
  type CheckoutValues,
} from "@/lib/checkout.schema";
import { formatMoney } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useCartQuery,
  useDistrictsQuery,
  useDivisionsQuery,
  usePlaceOrderMutation,
  useQuoteMutation,
  useThanasQuery,
} from "@/lib/store/shop-api";
import type { Place } from "@/lib/cart/types";

const placeName = (p: Place, locale: string) =>
  (locale === "bn" && p.nameBn) || p.name;

export function CheckoutForm() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { user, status } = useAppSelector((s) => s.auth);
  const cart = useCartQuery(
    { who: user?.id ?? "guest", lang: locale },
    { skip: status === "loading" },
  );
  const [quote, quoteState] = useQuoteMutation();
  const [place, placing] = usePlaceOrderMutation();
  const [formError, setFormError] = useState<string | null>(null);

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

  const divisionId = useWatch({ control, name: "divisionId" });
  const districtId = useWatch({ control, name: "districtId" });
  const thanaId = useWatch({ control, name: "thanaId" });
  const divisions = useDivisionsQuery();
  const districts = useDistrictsQuery(divisionId, { skip: !divisionId });
  const thanas = useThanasQuery(districtId, { skip: !districtId });

  const requote = (couponCode?: string) => {
    if (!thanaId) return;
    void quote({ thanaId, couponCode: couponCode || undefined, lang: locale });
  };
  // Delivery depends on the area (and the basket): ask the server, never compute here.
  useEffect(() => {
    if (!thanaId) return;
    if (!shippingTracked.current) {
      shippingTracked.current = true;
      track("add_shipping_info", { locale });
    }
    void quote({
      thanaId,
      couponCode: getValues("couponCode") || undefined,
      lang: locale,
    });
  }, [thanaId, locale, cart.data?.subtotal, quote, getValues]);

  if (status === "loading" || cart.isLoading)
    return <p role="status">{t.common.loading}</p>;
  if (!cart.data || cart.data.lines.length === 0)
    return (
      <div className="space-y-4">
        <p>{t.checkout.emptyBasket}</p>
        <Button asChild variant="outline">
          <Link href={localePath(locale, "/shop")}>{t.cart.keepShopping}</Link>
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
          <Link href={localePath(locale, "/cart")}>{t.cart.viewBasket}</Link>
        </Button>
      </div>
    );

  const q = quoteState.data;
  const err = (k: keyof CheckoutValues) => {
    const m = errors[k]?.message;
    return m ? ((t.errors as Record<string, string>)[m] ?? m) : undefined;
  };

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    track("add_payment_info", { locale });
    const lines = (cart.data?.lines ?? []).map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
    }));
    try {
      const order = await place({
        body: toCheckoutBody(values),
        key: checkoutKey(),
        lang: locale,
      }).unwrap();
      finishCheckout();
      // Consented third-party tags only; our own purchase event is the server's.
      forwardPurchase(order, lines);
      rememberOrder({
        number: order.orderNumber,
        phone: order.customerPhone.replace(/^\+88/, ""),
      });
      router.push(localePath(locale, `/order/${order.orderNumber}`));
    } catch (e) {
      setFormError(apiMessage(e, t.errors.generic));
    }
  });

  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid gap-8 lg:grid-cols-[1fr_22rem]"
    >
      <div className="space-y-8">
        {!user && status !== "authenticated" ? (
          <p className="text-sm">
            {t.checkout.signInHint}{" "}
            <Link
              href={`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, "/checkout"))}`}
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
                    {placeName(d, locale)}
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
                    {placeName(d, locale)}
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
                    {placeName(d, locale)}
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
                      {new Date(`${d}T00:00:00Z`).toLocaleDateString(
                        locale === "bn" ? "bn-BD" : "en-GB",
                        {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          timeZone: "UTC",
                        },
                      )}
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
              <span>{formatMoney(l.lineTotal, locale)}</span>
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
            <dd>{formatMoney(q?.subtotal ?? cart.data.subtotal, locale)}</dd>
          </div>
          {q && Number(q.discountTotal) > 0 ? (
            <div className="flex justify-between">
              <dt>{t.checkout.discount}</dt>
              <dd>−{formatMoney(q.discountTotal, locale)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>{t.checkout.deliveryFee}</dt>
            <dd>
              {q
                ? Number(q.deliveryFee) === 0
                  ? t.checkout.free
                  : formatMoney(q.deliveryFee, locale)
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between border-t border-biscuit pt-2 text-base font-semibold">
            <dt>{t.checkout.total}</dt>
            <dd>{q ? formatMoney(q.total, locale) : "—"}</dd>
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
        {formError ? (
          <p role="alert" className="text-sm text-burgundy">
            {formError}
          </p>
        ) : null}
        <Button
          type="submit"
          className="w-full"
          disabled={placing.isLoading || !q || quoteState.isError}
        >
          {placing.isLoading ? t.checkout.placing : t.checkout.place}
        </Button>
      </aside>
    </form>
  );
}
