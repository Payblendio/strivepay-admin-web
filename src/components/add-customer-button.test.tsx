// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddCustomerButton } from "./add-customer-button";
import { adminFetch } from "@/lib/admin-session";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock("next/image", () => ({ default: ({ alt, src }: { alt: string; src: string }) => <span role="img" aria-label={alt || "illustration"} data-src={src} /> }));
vi.mock("@/lib/admin-session", () => ({ adminFetch: vi.fn() }));

const COUNTRIES = [
  { code: "NG", name: "Nigeria", individualSupported: true, corporateSupported: true },
  { code: "GB", name: "United Kingdom", individualSupported: true, corporateSupported: false },
  { code: "KP", name: "Nowhere", individualSupported: false, corporateSupported: false },
];

function reply(body: unknown, ok = true, status = ok ? 200 : 400) {
  return { ok, status, json: async () => body } as Response;
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  refresh.mockReset();
  vi.mocked(adminFetch).mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => reply(COUNTRIES)));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function open() {
  render(<AddCustomerButton />);
  fireEvent.click(screen.getByRole("button", { name: /Add customer/ }));
  await screen.findByText("What kind of customer?");
}

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("Add customer dialog", () => {
  it("starts on the account type step with a three-step stepper for personal accounts", async () => {
    await open();
    expect(screen.getAllByRole("img").length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("button", { name: /Personal account/ }));
    const steps = within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem");
    expect(steps.map((item) => item.textContent)).toEqual([expect.stringContaining("Account type"), expect.stringContaining("Customer"), expect.stringContaining("Review")]);
    expect(steps[0].textContent).toContain("completed");
    expect(steps[1].getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("Step 2 of 3")).toBeTruthy();
  });

  it("adds a company step for business accounts and blocks Continue until it is valid", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Business account/ }));
    expect(screen.getByText("Tell us about the company")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(screen.getByText("Enter the company's legal name")).toBeTruthy();
    expect(screen.getByText("Enter the company registration number")).toBeTruthy();
    expect(screen.getByText("Choose the country where the company is registered")).toBeTruthy();
    expect(screen.queryByText("Who owns the account?")).toBeNull();
  });

  it("only offers countries the platform supports for each purpose", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Business account/ }));
    const incorporation = await screen.findByLabelText("Country of incorporation") as HTMLSelectElement;
    await waitFor(() => expect(incorporation.disabled).toBe(false));
    expect([...incorporation.options].map((option) => option.textContent)).toEqual(["Choose a country", "Nigeria"]);
  });

  it("validates the person step, then reviews and creates a personal customer with a StrivePay address", async () => {
    vi.mocked(adminFetch).mockResolvedValue(reply({ customerId: "11111111-1111-1111-1111-111111111111", email: "staff@strivepay.io", accountType: "PERSONAL" }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Personal account/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(screen.getByText("Enter the first name")).toBeTruthy();
    expect(screen.getByText("Enter an email address")).toBeTruthy();

    type("First name", "Ada");
    type("Last name", "Okafor");
    type("Email address", "Staff@StrivePay.io");
    expect(screen.getByRole("note").textContent).toContain("StrivePay address");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));

    expect(await screen.findByText("Review and create")).toBeTruthy();
    expect(screen.getByText("staff@strivepay.io")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Create customer/ }));

    expect(await screen.findByText("Customer created")).toBeTruthy();
    const [url, init] = vi.mocked(adminFetch).mock.calls[0];
    expect(url).toBe("/api/admin/customers");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "staff@strivepay.io", givenName: "Ada", familyName: "Okafor", country: "NG", phoneE164: null, accountType: "PERSONAL", business: null });
    expect(screen.getByRole("link", { name: "View customer" }).getAttribute("href")).toBe("/customers/11111111-1111-1111-1111-111111111111");
    expect(refresh).toHaveBeenCalled();
  });

  it("sends the company and owner for a business customer", async () => {
    vi.mocked(adminFetch).mockResolvedValue(reply({ customerId: "22222222-2222-2222-2222-222222222222", email: "owner@aurora.com", accountType: "BUSINESS" }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Business account/ }));
    type("Legal company name", "Aurora Ledger Ltd");
    type("Registration number", "RC-123456");
    await waitFor(() => expect((screen.getByLabelText("Country of incorporation") as HTMLSelectElement).disabled).toBe(false));
    type("Country of incorporation", "NG");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));

    expect(await screen.findByText("Who owns the account?")).toBeTruthy();
    type("First name", "Ada");
    type("Last name", "Okafor");
    type("Work email address", "owner@aurora.com");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(await screen.findByText("Aurora Ledger Ltd")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Create customer/ }));

    expect(await screen.findByText("Business customer created")).toBeTruthy();
    expect(JSON.parse(String(vi.mocked(adminFetch).mock.calls[0][1]?.body))).toMatchObject({
      accountType: "BUSINESS",
      email: "owner@aurora.com",
      business: { legalName: "Aurora Ledger Ltd", registrationNumber: "RC-123456", country: "NG" },
    });
  });

  it("keeps the admin on the review step with the API's message when creation fails, and Back keeps their input", async () => {
    vi.mocked(adminFetch).mockResolvedValue(reply({ detail: "An account already exists for this email address" }, false, 409));
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Personal account/ }));
    type("First name", "Ada");
    type("Last name", "Okafor");
    type("Email address", "ada@gmail.com");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Create customer/ }));

    expect((await screen.findByRole("alert")).textContent).toContain("An account already exists for this email address.");
    expect(screen.getByText("Review and create")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    expect((screen.getByLabelText("Email address") as HTMLInputElement).value).toBe("ada@gmail.com");
  });
});
