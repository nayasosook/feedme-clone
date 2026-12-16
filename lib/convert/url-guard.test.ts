import { describe, expect, test } from "vitest";

import { assertPublicUrl, parseConvertUrl } from "@/lib/convert/url-guard";

// DNS 조회는 외부 경계이므로 테스트에서만 대체한다.
const lookupTo = (...addresses: string[]) => async () => addresses;

describe("parseConvertUrl", () => {
  test("빈 입력은 empty로 거부한다", () => {
    expect(parseConvertUrl("   ")).toEqual({ ok: false, reason: "empty" });
  });

  test.each(["not a url", "ftp://example.com/a", "javascript:alert(1)", "example.com"])(
    "http/https 주소가 아닌 %s는 invalid로 거부한다",
    (input) => {
      expect(parseConvertUrl(input)).toEqual({ ok: false, reason: "invalid" });
    }
  );

  test("https 주소는 앞뒤 공백을 지우고 받는다", () => {
    const result = parseConvertUrl("  https://stephango.com/file-over-app ");
    expect(result.ok && result.url.href).toBe("https://stephango.com/file-over-app");
  });
});

describe("assertPublicUrl", () => {
  test.each([
    "http://localhost/a",
    "http://foo.localhost/a",
    "http://127.0.0.1/a",
    "http://127.1.2.3/a",
    "http://10.0.0.5/a",
    "http://192.168.0.12:8080/admin",
    "http://172.16.0.1/a",
    "http://172.31.255.255/a",
    "http://169.254.169.254/latest/meta-data",
    "http://0.0.0.0/a",
    "http://[::1]/a",
    "http://[fe80::1]/a",
    "http://[fc00::1]/a",
    "http://[fd12:3456::1]/a",
    "http://[::ffff:127.0.0.1]/a",
    "http://2130706433/a", // 127.0.0.1의 10진 표기
  ])("%s는 요청하지 않고 거부한다", async (href) => {
    await expect(assertPublicUrl(new URL(href), lookupTo("93.184.216.34"))).rejects.toMatchObject({
      code: "BLOCKED_ADDRESS",
    });
  });

  test.each(["http://172.15.0.1/a", "http://172.32.0.1/a", "http://8.8.8.8/a"])(
    "사설 대역 바로 바깥인 %s는 통과한다",
    async (href) => {
      await expect(assertPublicUrl(new URL(href), lookupTo("8.8.8.8"))).resolves.toBeUndefined();
    }
  );

  test("공개 도메인이 사설 IP로 해석되면 거부한다", async () => {
    await expect(
      assertPublicUrl(new URL("https://internal.example.com/"), lookupTo("10.1.2.3"))
    ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  test("해석된 주소 중 하나라도 사설이면 거부한다", async () => {
    await expect(
      assertPublicUrl(new URL("https://mixed.example.com/"), lookupTo("93.184.216.34", "::1"))
    ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  test("공개 도메인이 공개 IP로 해석되면 통과한다", async () => {
    await expect(
      assertPublicUrl(new URL("https://stephango.com/"), lookupTo("93.184.216.34"))
    ).resolves.toBeUndefined();
  });

  test("해석에 실패하면 가져오기 실패로 다룬다", async () => {
    const failing = async () => {
      throw new Error("ENOTFOUND");
    };
    await expect(
      assertPublicUrl(new URL("https://nope.invalid/"), failing)
    ).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });
});
