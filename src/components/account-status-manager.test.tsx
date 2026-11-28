// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountStatusManager, statusAction } from "./account-status-manager";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin-session", () => ({ adminFetch: vi.fn() }));
vi.mock("@/lib/swal", () => ({ promptReason: vi.fn(), notifySuccess: vi.fn() }));

afterEach(cleanup);

describe("account status actions", () => {
  it("names reopening for closed accounts and reactivating for suspended ones", () => {
    expect(statusAction("CLOSED", "ACTIVE").label).toBe("Reopen account");
    expect(statusAction("SUSPENDED", "ACTIVE").label).toBe("Reactivate account");
    expect(statusAction("RESTRICTED", "ACTIVE").label).toBe("Reactivate account");
    expect(statusAction("ACTIVE", "SUSPENDED").label).toBe("Suspend account");
    expect(statusAction("ACTIVE", "RESTRICTED").label).toBe("Restrict account");
  });

  it("tells the admin the reason stays internal and the customer is emailed", () => {
    for (const target of ["ACTIVE", "RESTRICTED", "SUSPENDED"]) {
      const text = statusAction("ACTIVE", target).text;
      expect(text).toMatch(/emailed/);
      expect(text).toMatch(/not included in the email/);
    }
  });

  it("renders one button per allowed change and nothing else", () => {
    render(<AccountStatusManager partyId="p" status="CLOSED" targets={["ACTIVE"]} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Reopen account" })).toBeTruthy();
  });

  it("offers suspend and restrict on an active account", () => {
    render(<AccountStatusManager partyId="p" status="ACTIVE" targets={["RESTRICTED", "SUSPENDED"]} />);
    expect(screen.getByRole("button", { name: "Restrict account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Suspend account" })).toBeTruthy();
  });
});
