// app/(admin)/settings/page.tsx
/* Hallmark · shape: app screen · genre: modern-minimal (inferred) · theme: brand (locked DESIGN.md)
 * redesign: full · scope: app · contrast: pass · v2.0.0
 * waive 26a: focus-visible rings live in the shadcn primitives (button.tsx, input.tsx,
 *   textarea.tsx) per DESIGN.md's component source of truth; this file composes them.
 * waive 26b: :disabled styling likewise lives in button.tsx (disabled:opacity-50). */
"use client";

import { CircleAlert, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";

/** GET /settings — same shape as the public settings endpoint. */
type Settings = {
  delivery_suburbs: string[];
  order_cutoff_time: string | null; // HH:MM
  pickup_start_time: string | null; // HH:MM
  pickup_end_time: string | null; // HH:MM
  store_phone: string;
  store_phone_alternate: string;
  store_email: string;
  pickup_address: string;
  pickup_map_url: string;
};

/** PUT /settings payload — exactly the known keys; nothing else is ever sent. */
type SettingsPayload = {
  delivery_suburbs: string[];
  order_cutoff_time: string | null;
  pickup_start_time: string | null;
  pickup_end_time: string | null;
  store_phone: string | null;
  store_phone_alternate: string | null;
  store_email: string | null;
  pickup_address: string | null;
  pickup_map_url: string | null;
};

type FormState = Omit<Settings, "delivery_suburbs"> & { suburbsText: string };

/** The API stores HH:MM but may return "HH:MM:SS" — normalize to HH:MM for inputs and PUTs. */
function toHHMM(time: string | null): string {
  return time ? time.slice(0, 5) : "";
}

function toForm(settings: Settings): FormState {
  return {
    ...settings,
    order_cutoff_time: toHHMM(settings.order_cutoff_time),
    pickup_start_time: toHHMM(settings.pickup_start_time),
    pickup_end_time: toHHMM(settings.pickup_end_time),
    suburbsText: settings.delivery_suburbs.join("\n"),
  };
}

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let cancelled = false;
    api
      .get<Settings>("/settings")
      .then((data) => {
        if (!cancelled) setForm(toForm(data));
      })
      .catch((err) => {
        if (!cancelled)
          setLoadError(err instanceof ApiError ? err.message : "Failed to load settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaved(false);
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    setSaved(false);

    const body: SettingsPayload = {
      delivery_suburbs: form.suburbsText
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
      order_cutoff_time: form.order_cutoff_time ? form.order_cutoff_time.slice(0, 5) : null,
      pickup_start_time: form.pickup_start_time ? form.pickup_start_time.slice(0, 5) : null,
      pickup_end_time: form.pickup_end_time ? form.pickup_end_time.slice(0, 5) : null,
      store_phone: form.store_phone,
      store_phone_alternate: form.store_phone_alternate,
      store_email: form.store_email,
      pickup_address: form.pickup_address,
      pickup_map_url: form.pickup_map_url,
    };

    try {
      await api.put<Settings>("/settings", body);
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFieldErrors(err.errors ?? {});
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  function fieldError(key: string): string | null {
    const messages = fieldErrors[key];
    return messages && messages.length > 0 ? messages.join(" ") : null;
  }

  function renderField(
    key: Exclude<keyof FormState, "suburbsText">,
    label: string,
    type: string,
    props: { placeholder?: string; autoComplete?: string } = {},
    helper?: string,
  ) {
    const error = fieldError(key);
    const fieldId = `settings-${key}`;
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={fieldId}>{label}</Label>
        <Input
          id={fieldId}
          type={type}
          value={form?.[key] ?? ""}
          onChange={(e) => set(key, e.target.value)}
          aria-invalid={error ? true : undefined}
          className={undefined}
          {...props}
        />
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : (
          helper && (
            <p className="text-muted-foreground text-xs" id={`${fieldId}-helper`}>
              {helper}
            </p>
          )
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Configure kitchen details, delivery zones, cutoff times for order changes, and the pickup
          window.
        </p>
      </div>

      {loading && (
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {Array.from({ length: 3 }).map((_, section) => (
              <div key={section} className="flex flex-col gap-4">
                <Skeleton className="h-4 w-28" />
                <div className="grid gap-4 sm:grid-cols-2">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-9 w-full" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!loading && loadError && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CircleAlert className="text-destructive size-5" aria-hidden />
              Couldn&apos;t load settings
            </CardTitle>
            <CardDescription>{loadError}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Try again
            </Button>
          </CardFooter>
        </Card>
      )}

      {!loading && !loadError && form && (
        <form onSubmit={onSubmit}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Store settings</CardTitle>
              <CardDescription>
                Changes apply immediately to the storefront once saved.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-6">
              {formError && (
                <p className="text-destructive text-sm" role="alert">
                  {formError}
                </p>
              )}

              {/* Delivery area — the suburbs the kitchen curates, one per line. */}
              <section aria-labelledby="settings-delivery-heading" className="flex flex-col gap-4">
                <h2 id="settings-delivery-heading" className="text-base font-semibold">
                  Delivery area
                </h2>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="delivery_suburbs">Delivery suburbs</Label>
                  <Textarea
                    id="delivery_suburbs"
                    placeholder={"One suburb per line, e.g.\nParramatta\nHarris Park"}
                    className="min-h-32 max-h-80"
                    rows={12}
                    value={form.suburbsText}
                    onChange={(e) => set("suburbsText", e.target.value)}
                    aria-invalid={fieldError("delivery_suburbs") ? true : undefined}
                  />
                  {fieldError("delivery_suburbs") ? (
                    <p className="text-destructive text-sm" role="alert">
                      {fieldError("delivery_suburbs")}
                    </p>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      One suburb per line. Customers see these as the delivery zone check.
                    </p>
                  )}
                </div>
              </section>

              <Separator />

              {/* Order and pickup windows — the times that gate when orders change. */}
              <section aria-labelledby="settings-windows-heading" className="flex flex-col gap-4">
                <h2 id="settings-windows-heading" className="text-base font-semibold">
                  Order and pickup windows
                </h2>
                <p className="text-muted-foreground text-xs">
                  Orders can&apos;t be changed after the cutoff time. Pickup runs between the start
                  and end times.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  {renderField("order_cutoff_time", "Order cutoff time", "time")}
                  {renderField("pickup_start_time", "Pickup window start", "time")}
                  {renderField("pickup_end_time", "Pickup window end", "time")}
                </div>
              </section>

              <Separator />

              {/* Contact and pickup point — where customers find the kitchen. */}
              <section aria-labelledby="settings-contact-heading" className="flex flex-col gap-4">
                <h2 id="settings-contact-heading" className="text-base font-semibold">
                  Contact and pickup point
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {renderField("store_phone", "Store phone", "tel", { autoComplete: "tel" })}
                  {renderField("store_phone_alternate", "Alternate phone", "tel")}
                  {renderField("store_email", "Store email", "email", { autoComplete: "email" })}
                  {renderField("pickup_map_url", "Pickup map URL", "url", {
                    placeholder: "https://maps.example.com/…",
                  })}
                </div>
                {renderField("pickup_address", "Pickup address", "text", {
                  autoComplete: "street-address",
                })}
              </section>
            </CardContent>

            <CardFooter className="flex items-center gap-3">
              <Button type="submit" disabled={saving} className="active:translate-y-px">
                {saving ? (
                  <>
                    <Loader2 className="motion-safe:size-4 motion-safe:animate-spin" aria-hidden />
                    Saving…
                  </>
                ) : (
                  "Save settings"
                )}
              </Button>
              {saved && (
                <span className="text-muted-foreground text-sm" role="status">
                  Settings updated.
                </span>
              )}
            </CardFooter>
          </Card>
        </form>
      )}
    </div>
  );
}
