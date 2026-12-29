import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api.js";

describe("api", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses JSON responses and adds Content-Type for bodies without clobbering custom headers", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      text: async () => JSON.stringify({ ok: true })
    }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await api("/api/guest/queue", {
      method: "POST",
      headers: { "X-Guest-Id": "guest12345" },
      body: JSON.stringify({ uri: "spotify:track:abc" })
    });

    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("/api/guest/queue", {
      method: "POST",
      headers: {
        "X-Guest-Id": "guest12345",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ uri: "spotify:track:abc" })
    });
  });

  it("returns null for empty 204 responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 204,
        statusText: "No Content",
        text: async () => ""
      }))
    );

    expect(await api("/api/player/pause", { method: "PUT" })).toBeNull();
  });

  it("throws an Error carrying status and payload on non-2xx responses", async () => {
    const payload = { error: "Rate limited", rateLimit: { remaining: 0 } };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        text: async () => JSON.stringify(payload)
      }))
    );

    await expect(api("/api/guest/queue", { method: "POST" })).rejects.toMatchObject({
      message: "Rate limited",
      status: 429,
      payload
    });
  });
});
