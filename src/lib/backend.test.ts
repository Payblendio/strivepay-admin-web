import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = vi.hoisted(() => ({ value: new Headers() as Headers | Error }));
vi.mock("next/headers", () => ({
  headers: async () => {
    if (incoming.value instanceof Error) throw incoming.value;
    return incoming.value;
  },
}));

import { backend, visitorHeaders } from "./backend";

afterEach(() => vi.restoreAllMocks());

describe("backend client forwarding", () => {
  it("passes the visitor's address and browser on to the API", async () => {
    incoming.value = new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "Mozilla/5.0 Test" });
    expect(await visitorHeaders()).toEqual({ "X-Forwarded-For": "203.0.113.9", "User-Agent": "Mozilla/5.0 Test" });
  });

  it("falls back to x-real-ip", async () => {
    incoming.value = new Headers({ "x-real-ip": "198.51.100.7" });
    expect(await visitorHeaders()).toEqual({ "X-Forwarded-For": "198.51.100.7" });
  });

  it("sends nothing extra when there is no request in scope", async () => {
    incoming.value = new Error("outside a request scope");
    expect(await visitorHeaders()).toEqual({});
  });

  it("adds the visitor headers to every backend call and lets callers override them", async () => {
    incoming.value = new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "Browser" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
    await backend("/v1/admin/auth/login", { headers: { "User-Agent": "Override" } });
    const sent = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(sent["X-Forwarded-For"]).toBe("203.0.113.9");
    expect(sent["User-Agent"]).toBe("Override");
    expect(sent.Accept).toBe("application/json");
  });
});
