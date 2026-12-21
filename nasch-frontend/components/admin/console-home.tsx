"use client";

import { useLocale } from "@/components/locale-provider";
import { useAppSelector } from "@/lib/store/hooks";

export function ConsoleHome() {
  const { t } = useLocale();
  const user = useAppSelector((s) => s.auth.user);
  if (!user) return null;
  return (
    <main className="space-y-4">
      <h1 className="font-display text-3xl font-semibold">{t.admin.title}</h1>
      <p>
        {t.admin.welcome} <strong>{user.fullName}</strong>
      </p>
      <section aria-labelledby="perms">
        <h2 id="perms" className="mb-2 text-lg font-medium">
          {t.admin.permissions}
        </h2>
        {user.role === "OWNER" ? (
          <p>Owner — all permissions</p>
        ) : user.permissions.length ? (
          <ul className="flex flex-wrap gap-2">
            {user.permissions.map((p) => (
              <li
                key={p}
                className="rounded-full border border-biscuit bg-ivory px-3 py-1 text-sm"
              >
                {p}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t.admin.none}</p>
        )}
      </section>
    </main>
  );
}
