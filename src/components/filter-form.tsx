"use client";

import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/primitives";

/**
 * Filter bar for list pages. A plain `<form method="get">` makes the browser reload the whole page, which
 * drops the sidebar, scroll position and any open panels. `next/form` submits the same query string but
 * navigates inside the app, so only the results change.
 *
 * The form is keyed on the current query string so the fields always show what the URL says, including after
 * the user follows a link or presses Back.
 */
export function FilterForm({ children, className = "ops-toolbar" }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return <Form key={query} action={pathname} className={className}>{children}</Form>;
}

export function FilterSubmit({ children = "Filter" }: { children?: ReactNode }) {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={pending}>{children}</Button>;
}
