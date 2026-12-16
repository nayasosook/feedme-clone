import { describe, expect, test } from "vitest";

import { buildLlmText, downloadFilename } from "@/lib/export";

describe("buildLlmText", () => {
  test("프롬프트가 있으면 빈 줄 하나를 두고 본문 앞에 붙인다", () => {
    expect(buildLlmText("요약해줘", "# 제목\n\n본문")).toBe("요약해줘\n\n# 제목\n\n본문");
  });

  test.each(["", "   ", "\n"])("프롬프트가 %j이면 본문만 돌려준다", (prompt) => {
    expect(buildLlmText(prompt, "# 제목")).toBe("# 제목");
  });

  test("직접 입력한 프롬프트의 앞뒤 공백은 지운다", () => {
    expect(buildLlmText("  핵심만 정리해줘 \n", "본문")).toBe("핵심만 정리해줘\n\n본문");
  });

  test("매우 긴 본문도 자르지 않는다", () => {
    const body = "가".repeat(500_000);
    expect(buildLlmText("요약해줘", body)).toHaveLength("요약해줘\n\n".length + body.length);
  });
});

describe("downloadFilename", () => {
  test("페이지 제목으로 .md 파일명을 만든다", () => {
    expect(downloadFilename("File over app", "stephango.com")).toBe("File-over-app.md");
  });

  test("파일명에 쓸 수 없는 문자는 뺀다", () => {
    expect(downloadFilename('a/b\\c:d*e?f"g<h>i|j', "x.com")).toBe("abcdefghij.md");
  });

  test("제목이 없으면 도메인을 쓴다", () => {
    expect(downloadFilename("", "developer.mozilla.org")).toBe("developer.mozilla.org.md");
    expect(downloadFilename("  ", "example.com")).toBe("example.com.md");
  });

  test("한글 제목은 그대로 쓰고 너무 길면 줄인다", () => {
    expect(downloadFilename("로컬 퍼스트 앱", "a.dev")).toBe("로컬-퍼스트-앱.md");
    expect(downloadFilename("a".repeat(200), "a.dev").length).toBeLessThanOrEqual(63);
  });

  test("제목이 기호뿐이면 도메인으로 대신한다", () => {
    expect(downloadFilename("???", "example.com")).toBe("example.com.md");
  });
});
