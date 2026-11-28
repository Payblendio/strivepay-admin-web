// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BulkBar, RowCheck, SelectAllCheck, SelectionProvider, summarizeBulk, type BulkResult } from "./customer-selection";
import { adminFetch } from "@/lib/admin-session";
import { notifyList, promptBulkAction } from "@/lib/swal";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/admin-session", () => ({ adminFetch: vi.fn() }));
vi.mock("@/lib/swal", () => ({ promptBulkAction: vi.fn(), notifyList: vi.fn() }));

const IDS = ["a", "b", "c"];

function Harness() {
  return (
    <SelectionProvider>
      <BulkBar />
      <SelectAllCheck ids={IDS} />
      {IDS.map((id) => <RowCheck key={id} id={id} label={`${id}@mail.test`} />)}
    </SelectionProvider>
  );
}

function reply(body: unknown, ok = true) {
  return { ok, json: async () => body } as Response;
}

beforeEach(() => {
  vi.mocked(adminFetch).mockReset();
  vi.mocked(promptBulkAction).mockReset();
  vi.mocked(notifyList).mockReset();
  refresh.mockReset();
});
afterEach(cleanup);

describe("customer selection", () => {
  it("shows no bulk bar until something is ticked", () => {
    render(<Harness />);
    expect(screen.queryByRole("region", { name: "Bulk actions" })).toBeNull();
    fireEvent.click(screen.getByLabelText("Select a@mail.test"));
    expect(screen.getByText("1 selected")).toBeTruthy();
  });

  it("selects and clears the whole page with the header box, and shows a partial state", () => {
    render(<Harness />);
    const all = screen.getByLabelText("Select all customers on this page") as HTMLInputElement;
    fireEvent.click(all);
    expect(screen.getByText("3 selected")).toBeTruthy();
    expect(all.checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Select b@mail.test"));
    expect(screen.getByText("2 selected")).toBeTruthy();
    expect(all.checked).toBe(false);
    expect(all.indeterminate).toBe(true);
    fireEvent.click(all);
    expect(screen.getByText("3 selected")).toBeTruthy();
    fireEvent.click(all);
    expect(screen.queryByText(/selected/)).toBeNull();
  });

  it("marks the ticked accounts with the reason and the domain-blocking choice, then reports and refreshes", async () => {
    vi.mocked(promptBulkAction).mockResolvedValue({ reason: "Fake sign-ups", blockDomains: true });
    vi.mocked(adminFetch).mockResolvedValue(reply({ results: [
      { id: "a", email: "a@mail.test", outcome: "MARKED", detail: "Marked; mail.test blocked for future sign-ups" },
      { id: "b", email: "b@mail.test", outcome: "MARKED", detail: "Marked as bad faith and signed out" },
    ] }));
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("Select a@mail.test"));
    fireEvent.click(screen.getByLabelText("Select b@mail.test"));
    fireEvent.click(screen.getByRole("button", { name: "Mark as bad faith" }));
    await waitFor(() => expect(notifyList).toHaveBeenCalled());
    expect(promptBulkAction).toHaveBeenCalledWith(expect.objectContaining({ offerDomainBlock: true, title: "Mark 2 accounts as bad faith?" }));
    const [url, init] = vi.mocked(adminFetch).mock.calls[0];
    expect(url).toBe("/api/admin/customers/bulk");
    expect(JSON.parse(String(init?.body))).toEqual({ action: "MARK", ids: ["a", "b"], reason: "Fake sign-ups", blockDomains: true });
    expect(notifyList).toHaveBeenCalledWith("2 accounts marked as bad faith", ["1 email domain blocked for future sign-ups"], "success");
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByText(/selected/)).toBeNull();
  });

  it("asks the admin to type DELETE before deleting and sends nothing when they cancel", async () => {
    vi.mocked(promptBulkAction).mockResolvedValue(null);
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("Select c@mail.test"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(promptBulkAction).toHaveBeenCalled());
    expect(promptBulkAction).toHaveBeenCalledWith(expect.objectContaining({ requireWord: "DELETE", title: "Delete 1 account?" }));
    expect(adminFetch).not.toHaveBeenCalled();
    expect(screen.getByText("1 selected")).toBeTruthy();
  });

  it("keeps the selection and shows the error when the request fails", async () => {
    vi.mocked(promptBulkAction).mockResolvedValue({ reason: "Fake accounts", blockDomains: false });
    vi.mocked(adminFetch).mockResolvedValue(reply({ detail: "Select at most 200 accounts at a time" }, false));
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("Select a@mail.test"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Select at most 200 accounts at a time");
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(notifyList).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("summarizeBulk", () => {
  const row = (outcome: string, detail: string, n = 1): BulkResult => ({ id: `id${n}`, email: `p${n}@mail.test`, outcome, detail });

  it("lists accounts that were kept and why", () => {
    const summary = summarizeBulk("DELETE", [row("DELETED", "Deleted"), row("KEPT", "Not deleted: it has ledger records. It stays suspended instead.", 2)]);
    expect(summary.title).toBe("1 of 2 accounts deleted");
    expect(summary.lines).toEqual(["p2@mail.test: Not deleted: it has ledger records. It stays suspended instead."]);
    expect(summary.tone).toBe("warning");
  });

  it("is a clean success when everything worked, and falls back to the id when there is no email", () => {
    expect(summarizeBulk("DELETE", [row("DELETED", "Deleted")]).title).toBe("1 account deleted");
    expect(summarizeBulk("MARK", [row("MARKED", "Marked")]).tone).toBe("success");
    expect(summarizeBulk("MARK", [{ id: "xyz", email: null, outcome: "SKIPPED", detail: "No such account" }]).lines).toEqual(["xyz: No such account"]);
  });

  it("caps the list at twelve problems and says how many more", () => {
    const rows = Array.from({ length: 15 }, (_, n) => row("KEPT", "has records", n));
    const lines = summarizeBulk("DELETE", rows).lines;
    expect(lines).toHaveLength(13);
    expect(lines.at(-1)).toBe("and 3 more");
  });
});
