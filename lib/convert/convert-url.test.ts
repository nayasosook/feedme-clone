import { describe, expect, test } from "vitest";

import { convertUrl } from "@/lib/convert/convert-url";

const lookup = async () => ["93.184.216.34"];

const ARTICLE = `<!doctype html><html lang="ko"><head>
<title>File over app | Steph Ango</title>
<meta property="og:title" content="File over app">
<meta name="author" content="Steph Ango">
<meta property="article:published_time" content="2023-07-01">
<link rel="icon" href="/favicon.png">
</head><body>
<nav><a href="/">Home</a><a href="/about">About</a></nav>
<article><h1>File over app</h1>
<p>If you want your writing to still be readable on a computer from the 2060s or 2160s, it is important that your notes can be read on a computer from the 1960s.</p>
<p>The files you create are more important than the tools you use to create them. Tools are ephemeral; the files you make should outlast them for decades to come.</p>
<ul><li>Choose open formats</li><li>Prefer plain text</li></ul>
</article><footer>© 2023</footer></body></html>`;

const NO_AUTHOR = `<!doctype html><html><head><title>Clipboard: writeText()</title></head><body>
<main><h1>Clipboard: writeText()</h1>
<p>The writeText() method of the Clipboard interface writes the specified text to the system clipboard, returning a Promise that is resolved once the system clipboard has been updated.</p>
<p>Calling this method requires a secure context and transient user activation in most browsers today.</p></main></body></html>`;

const EMPTY = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>`;

function deps(body: string, extra: Partial<Parameters<typeof convertUrl>[1]> = {}) {
  return {
    fetch: (async () =>
      new Response(body, { headers: { "content-type": "text/html" } })) as typeof fetch,
    lookup,
    timeoutMs: 1000,
    maxBytes: 5 * 1024 * 1024,
    ...extra,
  };
}

describe("convertUrl", () => {
  test("본문을 Markdown으로 뽑고 제목·저자·도메인·단어 수를 채운다", async () => {
    const result = await convertUrl("https://stephango.com/file-over-app", deps(ARTICLE));

    expect(result.title).toBe("File over app");
    expect(result.author).toBe("Steph Ango");
    expect(result.domain).toBe("stephango.com");
    expect(result.markdown).toContain("The files you create are more important than the tools");
    expect(result.markdown).toContain("- Choose open formats");
    expect(result.markdown).not.toContain("<p>");
    expect(result.wordCount).toBeGreaterThan(30);
    expect(result.favicon).toBe("https://stephango.com/favicon.png");
  });

  test("저자와 게시일을 찾지 못하면 빈 문자열로 둔다", async () => {
    const result = await convertUrl("https://developer.mozilla.org/docs/Clipboard", deps(NO_AUTHOR));

    expect(result.title).toBe("Clipboard: writeText()");
    expect(result.author).toBe("");
    expect(result.published).toBe("");
    expect(result.markdown).toContain("writes the specified text");
  });

  test("본문이 비어 있으면 EMPTY_CONTENT로 거부한다", async () => {
    await expect(convertUrl("https://spa.example/", deps(EMPTY))).rejects.toMatchObject({
      code: "EMPTY_CONTENT",
    });
  });

  test("빈 URL은 EMPTY_URL, 형식이 틀리면 INVALID_URL이다", async () => {
    await expect(convertUrl("  ", deps(ARTICLE))).rejects.toMatchObject({ code: "EMPTY_URL" });
    await expect(convertUrl("htp:/broken", deps(ARTICLE))).rejects.toMatchObject({ code: "INVALID_URL" });
  });

  test("사설 주소는 fetch를 부르지 않고 거부한다", async () => {
    let called = false;
    const fetchSpy = (async () => {
      called = true;
      return new Response("x");
    }) as typeof fetch;
    await expect(
      convertUrl("http://localhost:3000/", deps(ARTICLE, { fetch: fetchSpy }))
    ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    expect(called).toBe(false);
  });
});
