import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieGetMock = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: cookieGetMock,
  })),
}));

vi.mock("@/src/lib/server/api", () => ({
  apiBaseUrl: () => "http://api.internal:3001",
}));

import { SESSION_COOKIE_NAME } from "@/src/lib/shared/session-cookie";
import { ACTIVE_TENANT_COOKIE_NAME } from "@gebook/shared/domain/tenant-shared";
import { proxyToApi } from "./bff-proxy";

describe("bff-proxy", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    cookieGetMock.mockReset();
  });

  it("transmet session, tenant actif, Origin et streame le corps POST avec duplex: half", async () => {
    cookieGetMock.mockImplementation((name: string) => {
      if (name === SESSION_COOKIE_NAME) return { value: "sess-123" };
      if (name === ACTIVE_TENANT_COOKIE_NAME) return { value: "tenant-456" };
      return undefined;
    });

    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: {
          "content-type": "application/json",
          "content-disposition": "inline",
          "x-internal-secret": "ignore",
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const req = new Request("https://gebook.example/api/admin/works?page=2", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://gebook.example",
      },
      body: JSON.stringify({ title: "Test" }),
    });

    const res = await proxyToApi(req, ["works", "123"], {
      upstreamPrefix: "admin",
      includeActiveTenant: true,
      forwardOrigin: true,
      responseHeaders: ["content-type", "content-disposition"],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [targetUrl, init] = fetchMock.mock.calls[0] as unknown as [
      URL,
      RequestInit & { duplex?: string },
    ];
    expect(targetUrl.toString()).toBe("http://api.internal:3001/admin/works/123?page=2");
    expect(init.method).toBe("POST");
    expect(init.duplex).toBe("half");
    expect(init.body).toBe(req.body);

    const headers = init.headers as Headers;
    expect(headers.get("cookie")).toBe(
      `${SESSION_COOKIE_NAME}=sess-123; ${ACTIVE_TENANT_COOKIE_NAME}=tenant-456`,
    );
    expect(headers.get("origin")).toBe("https://gebook.example");
    expect(headers.get("content-type")).toBe("application/json");

    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("content-disposition")).toBe("inline");
    expect(res.headers.get("x-internal-secret")).toBeNull();
  });

  it("n'envoie ni body ni duplex sur une requête GET", async () => {
    cookieGetMock.mockReturnValue(undefined);
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const req = new Request("https://gebook.example/api/author/me/revenue");
    await proxyToApi(req, ["me", "revenue"], { upstreamPrefix: "authors" });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      URL,
      RequestInit & { duplex?: string },
    ];
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(init.duplex).toBeUndefined();
  });
});
