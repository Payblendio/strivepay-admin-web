"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { adminFetch } from "@/lib/admin-session";
import { notifySuccess, promptNewCustomer } from "@/lib/swal";

/** Lets an administrator create a customer, including one with a StrivePay address, which public sign-up refuses. */
export function AddCustomerButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    setError("");
    const input = await promptNewCustomer();
    if (!input) return;
    setBusy(true);
    const response = await adminFetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, phoneE164: input.phoneE164 || null }),
    });
    setBusy(false);
    const data = await response.json().catch(() => null) as { customerId?: string; email?: string; title?: string; detail?: string } | null;
    if (!response.ok || !data?.customerId) {
      setError(data?.detail ?? data?.title ?? "Could not create the customer.");
      return;
    }
    await notifySuccess("Customer created", `${data.email ?? "The customer"} was emailed a code to choose their password.`);
    router.push(`/customers/${data.customerId}`);
  }

  return (
    <div className="ops-detail-links">
      <Button size="small" variant="primary" loading={busy} onClick={() => void add()}>Add customer</Button>
      {error ? <small className="ops-inline-note" role="alert">{error}</small> : null}
    </div>
  );
}
