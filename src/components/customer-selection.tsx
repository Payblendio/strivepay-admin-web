"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { adminFetch } from "@/lib/admin-session";
import { notifyList, promptBulkAction } from "@/lib/swal";

type Store = {
  selected: ReadonlySet<string>;
  toggle: (id: string) => void;
  setMany: (ids: string[], on: boolean) => void;
  clear: () => void;
};

const SelectionContext = createContext<Store | null>(null);

function useSelection() {
  const store = useContext(SelectionContext);
  if (!store) throw new Error("Selection components must be inside <SelectionProvider>");
  return store;
}

/** Holds which customers are ticked on the current page. Key it on the page's query so it resets on navigation. */
export function SelectionProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback((id: string) => setSelected((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  const setMany = useCallback((ids: string[], on: boolean) => setSelected((current) => {
    const next = new Set(current);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    return next;
  }), []);
  const clear = useCallback(() => setSelected(new Set()), []);
  const value = useMemo(() => ({ selected, toggle, setMany, clear }), [selected, toggle, setMany, clear]);
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function RowCheck({ id, label }: { id: string; label: string }) {
  const { selected, toggle } = useSelection();
  return <input type="checkbox" className="ops-row-check" aria-label={`Select ${label}`} checked={selected.has(id)} onChange={() => toggle(id)} />;
}

export function SelectAllCheck({ ids }: { ids: string[] }) {
  const { selected, setMany } = useSelection();
  const count = ids.filter((id) => selected.has(id)).length;
  const all = ids.length > 0 && count === ids.length;
  return (
    <input
      type="checkbox"
      className="ops-row-check"
      aria-label="Select all customers on this page"
      checked={all}
      ref={(node) => { if (node) node.indeterminate = count > 0 && !all; }}
      onChange={() => setMany(ids, !all)}
    />
  );
}

export type BulkResult = { id: string; email: string | null; outcome: string; detail: string };

/** Turns the API's per-account results into a headline and short lines the admin can scan. */
export function summarizeBulk(action: "MARK" | "DELETE", results: BulkResult[]) {
  const done = results.filter((result) => result.outcome === "MARKED" || result.outcome === "DELETED").length;
  const verb = action === "DELETE" ? "deleted" : "marked as bad faith";
  const title = done === results.length
    ? `${done} account${done === 1 ? "" : "s"} ${verb}`
    : `${done} of ${results.length} account${results.length === 1 ? "" : "s"} ${verb}`;
  const problems = results.filter((result) => result.outcome !== "MARKED" && result.outcome !== "DELETED");
  const lines = problems.slice(0, 12).map((result) => `${result.email ?? result.id}: ${result.detail}`);
  if (problems.length > lines.length) lines.push(`and ${problems.length - lines.length} more`);
  const blocked = results.filter((result) => result.detail.includes("blocked for future sign-ups")).length;
  if (blocked) lines.push(`${blocked} email domain${blocked === 1 ? "" : "s"} blocked for future sign-ups`);
  return { title, lines, tone: problems.length ? ("warning" as const) : ("success" as const) };
}

/** Appears once something is ticked. Both actions ask for a reason; deleting also asks the admin to type DELETE. */
export function BulkBar() {
  const router = useRouter();
  const { selected, clear } = useSelection();
  const [busy, setBusy] = useState<"MARK" | "DELETE" | null>(null);
  const [error, setError] = useState("");
  if (selected.size === 0) return null;
  const count = selected.size;
  const noun = `${count} account${count === 1 ? "" : "s"}`;

  async function run(action: "MARK" | "DELETE") {
    setError("");
    const answer = action === "MARK"
      ? await promptBulkAction({
        title: `Mark ${noun} as bad faith?`,
        text: "They are suspended and signed out on every device. They are not emailed. You can still reactivate an account later from its page.",
        confirmLabel: "Mark as bad faith",
        offerDomainBlock: true,
      })
      : await promptBulkAction({
        title: `Delete ${noun}?`,
        text: "Each account is marked as bad faith, then deleted permanently. An account with any transaction, bank, wallet, support or deletion record is never deleted: it stays suspended and is listed for you. This cannot be undone.",
        confirmLabel: "Delete permanently",
        requireWord: "DELETE",
        offerDomainBlock: true,
      });
    if (!answer) return;
    setBusy(action);
    const response = await adminFetch("/api/admin/customers/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ids: [...selected], reason: answer.reason, blockDomains: answer.blockDomains }),
    });
    setBusy(null);
    const data = await response.json().catch(() => null) as { results?: BulkResult[]; title?: string; detail?: string } | null;
    if (!response.ok || !data?.results) {
      setError(data?.detail ?? data?.title ?? "The bulk action failed. Nothing was changed.");
      return;
    }
    const summary = summarizeBulk(action, data.results);
    clear();
    await notifyList(summary.title, summary.lines, summary.tone);
    router.refresh();
  }

  return (
    <div className="ops-bulk-bar" role="region" aria-label="Bulk actions">
      <strong>{count} selected</strong>
      <Button size="small" variant="secondary" loading={busy === "MARK"} disabled={busy !== null} onClick={() => void run("MARK")}>Mark as bad faith</Button>
      <Button size="small" variant="danger" loading={busy === "DELETE"} disabled={busy !== null} onClick={() => void run("DELETE")}>Delete</Button>
      <Button size="small" variant="quiet" disabled={busy !== null} onClick={clear}>Clear</Button>
      {error ? <small className="ops-inline-note" role="alert">{error}</small> : null}
    </div>
  );
}
