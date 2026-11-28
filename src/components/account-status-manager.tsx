"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { adminFetch } from "@/lib/admin-session";
import { promptReason, notifySuccess } from "@/lib/swal";

type Target = "ACTIVE" | "RESTRICTED" | "SUSPENDED";

const COPY_INTERNAL = "The reason below is for the audit trail only. It is not included in the email to the customer.";

export function statusAction(current: string, target: string) {
  if (target === "ACTIVE") {
    return current === "CLOSED"
      ? {
        label: "Reopen account",
        title: "Reopen this closed account?",
        text: `The customer can sign in again with their existing email and password, and is emailed that the account was reopened. They will need to sign in again on every device. ${COPY_INTERNAL}`,
        variant: "primary" as const,
      }
      : {
        label: "Reactivate account",
        title: "Reactivate this account?",
        text: `The customer can sign in and use StrivePay again, and is emailed that the account is active. ${COPY_INTERNAL}`,
        variant: "primary" as const,
      };
  }
  if (target === "SUSPENDED") {
    return {
      label: "Suspend account",
      title: "Suspend this account?",
      text: `The customer is signed out on every device and cannot sign in. If they enter the right password they are told the account is suspended. They are emailed. ${COPY_INTERNAL}`,
      variant: "danger" as const,
    };
  }
  return {
    label: "Restrict account",
    title: "Restrict this account?",
    text: `The customer is signed out on every device and cannot sign in while you review. If they enter the right password they are told the account is restricted. They are emailed. ${COPY_INTERNAL}`,
    variant: "secondary" as const,
  };
}

export function AccountStatusManager({
  partyId,
  status,
  targets,
}: {
  partyId: string;
  status: string;
  targets: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function change(target: Target) {
    setError("");
    const action = statusAction(status, target);
    const reason = await promptReason({ title: action.title, text: action.text, confirmLabel: action.label });
    if (!reason) return;
    setBusy(target);
    const response = await adminFetch(`/api/admin/customers/${partyId}/account/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: target, reason }),
    });
    setBusy(null);
    if (!response.ok) {
      const data = await response.json().catch(() => null) as { title?: string; detail?: string } | null;
      setError(data?.detail ?? data?.title ?? "Could not change the account status.");
      return;
    }
    await notifySuccess("Account status updated", "The customer has been emailed.");
    router.refresh();
  }

  return (
    <div className="ops-detail-links">
      {targets.map((target) => {
        const action = statusAction(status, target);
        return (
          <Button key={target} size="small" variant={action.variant} loading={busy === target} disabled={busy !== null} onClick={() => void change(target as Target)}>
            {action.label}
          </Button>
        );
      })}
      {error ? <small className="ops-inline-note" role="alert">{error}</small> : null}
    </div>
  );
}
