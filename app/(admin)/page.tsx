// app/(admin)/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, ClipboardList, CreditCard, UtensilsCrossed } from "lucide-react";

import { ApiError, api } from "@/lib/api";
import { formatNzd } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { isMenuPublished, type Menu } from "./menu/types";
import { type Paginated } from "./orders/types";

/** "YYYY-MM-DD" in the admin's local timezone. */
function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

type Settings = {
  order_cutoff_time?: string | null;
  pickup_start_time?: string | null;
  pickup_end_time?: string | null;
};

type Payment = {
  id: number;
  amount: number; // cents
  method?: string;
  paid_at?: string;
};

const OPEN_STATUSES = ["confirmed", "ready_for_pickup", "out_for_delivery"] as const;

/** True if the local time of day (minutes since midnight) is before the cutoff. */
function isBeforeCutoff(hhmm: string, now = new Date()): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (match === null) return false;
  const cutoffMinutes = Number(match[1]) * 60 + Number(match[2]);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes < cutoffMinutes;
}

function isTodayLocal(iso: string | undefined | null): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  return (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate(),
    ).padStart(2, "0")}` === localToday()
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export default function DashboardPage() {
  const today = localToday();

  const [menu, setMenu] = useState<Menu | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [openCounts, setOpenCounts] = useState<number[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [paymentsTotal, setPaymentsTotal] = useState<number | null>(null);
  const [paymentsCount, setPaymentsCount] = useState<number | null>(null);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    void (async () => {
      try {
        const result = await api.get<Paginated<Menu>>("/menus", {
          "filter[menu_date]": today,
          per_page: "1",
        });
        setMenu(result.data[0] ?? null);
      } catch (error) {
        setMenuError(errorMessage(error, "Failed to load today's menu."));
      }
    })();

    void (async () => {
      try {
        const result = await api.get<Settings>("/settings");
        setSettings(result);
      } catch (error) {
        setSettingsError(errorMessage(error, "Failed to load settings."));
      }
    })();

    void (async () => {
      try {
        const results = await Promise.all(
          OPEN_STATUSES.map((status) =>
            api.get<Paginated<unknown>>("/orders", {
              "filter[status]": status,
              per_page: "1",
            }),
          ),
        );
        setOpenCounts(results.map((result) => result.meta?.total ?? result.data.length));
      } catch (error) {
        setOpenCounts([]);
        setOrdersError(errorMessage(error, "Failed to load orders."));
      }
    })();

    void (async () => {
      try {
        const result = await api.get<Paginated<Payment>>("/payments", {
          sort: "-paid_at",
          per_page: "100",
        });
        const todays = result.data.filter((payment) => isTodayLocal(payment.paid_at));
        setPaymentsCount(todays.length);
        setPaymentsTotal(todays.reduce((sum, payment) => sum + payment.amount, 0));
      } catch (error) {
        setPaymentsTotal(0);
        setPaymentsCount(0);
        setPaymentsError(errorMessage(error, "Failed to load payments."));
      }
    })();
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  const cutoff = menu?.cutoff_time ?? settings?.order_cutoff_time ?? null;
  const orderingOpen = cutoff !== null ? isBeforeCutoff(cutoff) : null;
  const openTotal = openCounts?.reduce((sum, count) => sum + count, 0) ?? null;

  const main = menu?.items.find((item) => item.type === "main") ?? null;
  const extras = menu?.items.filter((item) => item.type === "extra") ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground text-sm tabular-nums">{today}</p>
      </div>
      <p className="text-muted-foreground -mt-4 text-sm">
        Today at a glance: the menu, the ordering window, open orders, and payments taken.
      </p>

      {/* Service strip: the four glanceables as figures and labels, one per column. */}
      <Card>
        <CardContent className="grid gap-6 px-6 py-5 md:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:px-0 lg:py-0 lg:divide-x lg:divide-border">
          {/* Open orders */}
          <div className="flex min-w-0 flex-col gap-1 lg:px-6 lg:py-5">
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <ClipboardList className="size-4" aria-hidden /> Open orders
            </p>
            {ordersError !== null ? (
              <p className="text-destructive text-sm">{ordersError}</p>
            ) : openCounts === null ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <p className="text-2xl font-bold tabular-nums">{openTotal}</p>
                <p className="text-muted-foreground grid grid-cols-3 gap-2 text-sm tabular-nums [&>span]:whitespace-nowrap">
                  <span>
                    <span className="font-medium text-foreground">{openCounts[0]}</span> confirmed
                  </span>
                  <span>
                    <span className="font-medium text-foreground">{openCounts[1]}</span> ready
                  </span>
                  <span>
                    <span className="font-medium text-foreground">{openCounts[2]}</span> out
                  </span>
                </p>
              </>
            )}
          </div>

          {/* Ordering window */}
          <div className="flex min-w-0 flex-col gap-1 lg:px-6 lg:py-5">
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <CalendarClock className="size-4" aria-hidden /> Ordering window
            </p>
            {settingsError !== null && menu?.cutoff_time == null ? (
              <p className="text-destructive text-sm">{settingsError}</p>
            ) : settings === null && menu?.cutoff_time == null ? (
              <Skeleton className="h-8 w-40" />
            ) : cutoff === null ? (
              <p className="text-2xl font-bold">No cutoff set</p>
            ) : (
              <>
                <p className="text-2xl font-bold tabular-nums">
                  <Badge variant={orderingOpen ? "default" : "secondary"}>
                    {orderingOpen ? "Open" : "Closed"}
                  </Badge>{" "}
                  <span className="text-muted-foreground text-base font-medium tabular-nums">
                    closes {cutoff}
                  </span>
                </p>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {settings?.pickup_start_time && settings?.pickup_end_time
                    ? `Pickup ${settings.pickup_start_time}–${settings.pickup_end_time}.`
                    : "Pickup times not set."}
                  {menu?.cutoff_time ? " Cutoff set on today's menu." : ""}
                </p>
              </>
            )}
          </div>

          {/* Payments today */}
          <div className="flex min-w-0 flex-col gap-1 lg:px-6 lg:py-5">
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <CreditCard className="size-4" aria-hidden /> Payments today
            </p>
            {paymentsError !== null ? (
              <p className="text-destructive text-sm">{paymentsError}</p>
            ) : paymentsTotal === null ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <>
                <p className="text-2xl font-bold tabular-nums">{formatNzd(paymentsTotal)}</p>
                <p className="text-muted-foreground text-sm">
                  {paymentsCount} payment{paymentsCount === 1 ? "" : "s"} recorded today.
                </p>
              </>
            )}
          </div>

          {/* Menu state: the fourth glanceable, so the strip answers everything at once. */}
          <div className="flex min-w-0 flex-col gap-1 lg:px-6 lg:py-5">
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <UtensilsCrossed className="size-4" aria-hidden /> Today&apos;s menu
            </p>
            {menuError !== null ? (
              <p className="text-destructive text-sm">{menuError}</p>
            ) : menu === null ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <>
                <p className="text-2xl font-bold">
                  <Badge variant={isMenuPublished(menu) ? "default" : "secondary"}>
                    {isMenuPublished(menu) ? "Published" : "Draft"}
                  </Badge>
                </p>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {menu.items.length} item{menu.items.length === 1 ? "" : "s"}, cutoff{" "}
                  {menu.cutoff_time ?? "global setting"}
                </p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Signature: today's menu as a ledger. The main carries the card; extras sit as a ruled price list. */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Today&apos;s menu</CardTitle>
            {menu !== null && (
              <Badge variant={isMenuPublished(menu) ? "default" : "secondary"}>
                {isMenuPublished(menu) ? "Published" : "Draft"}
              </Badge>
            )}
          </div>
          <CardDescription className="tabular-nums">
            {menu !== null ? `${today} · cutoff ${menu.cutoff_time ?? "global setting"}` : today}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {menuError !== null ? (
            <p className="text-destructive text-sm">{menuError}</p>
          ) : menu === null ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-72" />
              <Skeleton className="h-4 w-full max-w-md" />
              <Skeleton className="h-4 w-3/4 max-w-md" />
            </div>
          ) : (
            <>
              {main === null ? (
                <p className="text-muted-foreground text-sm">No main set for today&apos;s menu.</p>
              ) : (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-xl font-semibold">{main.name}</p>
                    {main.description && (
                      <p className="text-muted-foreground text-sm">{main.description}</p>
                    )}
                  </div>
                  <p className="text-2xl font-bold tabular-nums">{formatNzd(main.price)}</p>
                </div>
              )}
              {extras.length > 0 ? (
                <ul className="flex flex-col">
                  {extras.map((extra) => (
                    <li
                      key={extra.id}
                      className="flex items-baseline justify-between gap-4 border-t border-border py-2 first:border-t-0"
                    >
                      <div className="flex min-w-0 flex-col">
                        <span className="text-sm">{extra.name}</span>
                        {extra.description && (
                          <span className="text-muted-foreground text-sm">{extra.description}</span>
                        )}
                      </div>
                      <span className="text-muted-foreground text-sm tabular-nums">
                        {formatNzd(extra.price)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No extras on today&apos;s menu.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
