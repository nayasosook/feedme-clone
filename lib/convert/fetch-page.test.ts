import { describe, expect, test } from "vitest";

import { fetchPage } from "@/lib/convert/fetch-page";

const publicLookup = async () => ["93.184.216.34"];

function html(body: string, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

const deps = (fetchImpl: typeof fetch, extra = {}) => ({
  fetch: fetchImpl,
  lookup: publicLookup,
  timeoutMs: 1000,
  maxBytes: 1024,
  ...extra,
});

describe("fetchPage", () => {
  test("HTML 응답 본문을 문자열로 돌려준다", async () => {
    const result = await fetchPage(new URL("https://a.example/post"), deps(async () => html("<p>안녕</p>")));
    expect(result).toEqual({ html: "<p>안녕</p>", finalUrl: "https://a.example/post" });
  });

  test("일반 브라우저 형태의 User-Agent를 보낸다", async () => {
    let seen: string | null = null;
    await fetchPage(
      new URL("https://a.example/"),
      deps(async (_input, init) => {
        seen = new Headers(init?.headers).get("user-agent");
        return html("ok");
      })
    );
    expect(seen).toMatch(/Mozilla\/5\.0/);
  });

  test.each([404, 500])("%d 응답은 FETCH_FAILED로 보고 상태 코드를 메시지에 담는다", async (status) => {
    await expect(
      fetchPage(new URL("https://a.example/"), deps(async () => html("x", { status })))
    ).rejects.toMatchObject({ code: "FETCH_FAILED", message: expect.stringContaining(String(status)) });
  });

  test("연결 실패는 FETCH_FAILED다", async () => {
    await expect(
      fetchPage(
        new URL("https://a.example/"),
        deps(async () => {
          throw new TypeError("fetch failed");
        })
      )
    ).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });

  test("시간 제한을 넘기면 FETCH_FAILED로 끊는다", async () => {
    const hang: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    await expect(
      fetchPage(new URL("https://a.example/"), deps(hang, { timeoutMs: 20 }))
    ).rejects.toMatchObject({ code: "FETCH_FAILED", message: expect.stringContaining("시간") });
  });

  test.each(["application/pdf", "image/png", "application/json"])(
    "%s 응답은 NOT_HTML로 거부한다",
    async (type) => {
      await expect(
        fetchPage(
          new URL("https://a.example/"),
          deps(async () => new Response("x", { headers: { "content-type": type } }))
        )
      ).rejects.toMatchObject({ code: "NOT_HTML" });
    }
  );

  test("Content-Type의 charset이 euc-kr이면 그 인코딩으로 해석한다", async () => {
    // "안녕"을 EUC-KR로 인코딩한 바이트
    const bytes = new Uint8Array([0xbe, 0xc8, 0xb3, 0xe7]);
    const result = await fetchPage(
      new URL("https://a.example/"),
      deps(async () => new Response(bytes, { headers: { "content-type": "text/html; charset=euc-kr" } }))
    );
    expect(result.html).toBe("안녕");
  });

  test("알 수 없는 charset 이름이면 UTF-8로 읽는다", async () => {
    const result = await fetchPage(
      new URL("https://a.example/"),
      deps(async () => new Response("<p>안녕</p>", { headers: { "content-type": "text/html; charset=bogus-9" } }))
    );
    expect(result.html).toBe("<p>안녕</p>");
  });

  test("xhtml도 HTML로 받는다", async () => {
    const res = await fetchPage(
      new URL("https://a.example/"),
      deps(async () => new Response("<p>x</p>", { headers: { "content-type": "application/xhtml+xml" } }))
    );
    expect(res.html).toBe("<p>x</p>");
  });

  test("응답이 크기 제한을 넘으면 FETCH_FAILED로 끊는다", async () => {
    await expect(
      fetchPage(new URL("https://a.example/"), deps(async () => html("a".repeat(2000))))
    ).rejects.toMatchObject({ code: "FETCH_FAILED", message: expect.stringContaining("큽니다") });
  });

  test("content-length가 제한을 넘으면 본문을 읽지 않고 끊는다", async () => {
    await expect(
      fetchPage(
        new URL("https://a.example/"),
        deps(async () => html("a", { headers: { "content-type": "text/html", "content-length": "99999" } }))
      )
    ).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });

  test("리다이렉트를 따라가고 최종 주소를 돌려준다", async () => {
    const calls: string[] = [];
    const result = await fetchPage(
      new URL("https://a.example/old"),
      deps(async (input) => {
        calls.push(String(input));
        if (calls.length === 1) {
          return new Response(null, { status: 301, headers: { location: "/new" } });
        }
        return html("<p>새 글</p>");
      })
    );
    expect(calls).toEqual(["https://a.example/old", "https://a.example/new"]);
    expect(result.finalUrl).toBe("https://a.example/new");
  });

  test("사설 주소로 리다이렉트되면 그 주소는 요청하지 않고 거부한다", async () => {
    const calls: string[] = [];
    await expect(
      fetchPage(
        new URL("https://a.example/"),
        deps(async (input) => {
          calls.push(String(input));
          return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
        })
      )
    ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    expect(calls).toEqual(["https://a.example/"]);
  });

  test("공개 도메인이 사설 IP로 해석되는 리다이렉트도 거부한다", async () => {
    const lookup = async (host: string) => (host === "evil.example" ? ["10.0.0.9"] : ["93.184.216.34"]);
    await expect(
      fetchPage(
        new URL("https://a.example/"),
        deps(async () => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }), { lookup })
      )
    ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  test("리다이렉트가 끝없이 이어지면 FETCH_FAILED로 멈춘다", async () => {
    await expect(
      fetchPage(
        new URL("https://a.example/"),
        deps(async () => new Response(null, { status: 302, headers: { location: "/again" } }))
      )
    ).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });
});
