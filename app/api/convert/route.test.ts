import { describe, expect, test } from "vitest";

import { POST } from "@/app/api/convert/route";

function post(body: unknown) {
  return POST(
    new Request("http://app.test/api/convert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

describe("POST /api/convert", () => {
  test("빈 URL은 400과 EMPTY_URL을 돌려준다", async () => {
    const res = await post({ url: "" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, code: "EMPTY_URL", message: expect.any(String) });
  });

  test("형식이 틀린 URL은 400과 INVALID_URL을 돌려준다", async () => {
    const res = await post({ url: "ftp://example.com/x" });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_URL");
  });

  test("JSON이 아닌 본문도 EMPTY_URL로 다루고 멈추지 않는다", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("EMPTY_URL");
  });

  test.each(["http://localhost:3000/", "http://127.0.0.1/", "http://192.168.0.12:8080/admin", "http://[::1]/"])(
    "%s는 403과 BLOCKED_ADDRESS로 거부한다",
    async (url) => {
      const res = await post({ url });
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("BLOCKED_ADDRESS");
    }
  );
});
