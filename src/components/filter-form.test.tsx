// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ query: "status=CLOSED" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account-deletions",
  useSearchParams: () => new URLSearchParams(nav.query),
}));
// next/form needs the app router at runtime; here only the props the page relies on matter.
vi.mock("next/form", () => ({
  default: ({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) => (
    <form data-testid="form" data-action={action} className={className}>{children}</form>
  ),
}));

import { FilterForm, FilterSubmit } from "./filter-form";

afterEach(cleanup);

describe("filter form", () => {
  it("submits to the current page inside the app instead of reloading it", () => {
    render(<FilterForm><input name="status" defaultValue="CLOSED" /><FilterSubmit /></FilterForm>);
    const form = screen.getByTestId("form");
    expect(form.getAttribute("data-action")).toBe("/account-deletions");
    expect(form.className).toBe("ops-toolbar");
    expect(form.getAttribute("method")).toBeNull();
    expect(screen.getByRole("button", { name: "Filter" })).toBeTruthy();
  });

  it("remounts the fields when the URL changes so they show the active filter", () => {
    const { rerender } = render(<FilterForm><input name="q" defaultValue="" data-testid="field" /></FilterForm>);
    const field = screen.getByTestId("field") as HTMLInputElement;
    field.value = "typed but not submitted";
    nav.query = "q=ada";
    rerender(<FilterForm><input name="q" defaultValue="ada" data-testid="field" /></FilterForm>);
    expect((screen.getByTestId("field") as HTMLInputElement).value).toBe("ada");
  });
});
