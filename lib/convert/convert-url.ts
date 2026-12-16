import { parseHTML } from "linkedom";
import { Defuddle } from "defuddle/node";

import { ConvertError, URL_MESSAGES } from "@/lib/convert/errors";
import { fetchPage, type FetchPageDeps } from "@/lib/convert/fetch-page";
import { parseConvertUrl } from "@/lib/convert/url-guard";

export type ConvertResult = {
  title: string;
  author: string;
  published: string;
  domain: string;
  favicon: string;
  wordCount: number;
  markdown: string;
};

export async function convertUrl(input: string, deps: FetchPageDeps): Promise<ConvertResult> {
  const parsed = parseConvertUrl(input);
  if (!parsed.ok) {
    throw parsed.reason === "empty"
      ? new ConvertError("EMPTY_URL", URL_MESSAGES.empty)
      : new ConvertError("INVALID_URL", URL_MESSAGES.invalid);
  }

  const { html, finalUrl } = await fetchPage(parsed.url, deps);
  const { document } = parseHTML(html);
  const page = await Defuddle(document as unknown as Document, finalUrl, { markdown: true });

  const markdown = (page.content ?? "").trim();
  if (!markdown) {
    throw new ConvertError("EMPTY_CONTENT", "페이지는 열렸지만 읽을 본문이 비어 있습니다.");
  }

  const final = new URL(finalUrl);
  return {
    title: page.title?.trim() ?? "",
    author: page.author?.trim() ?? "",
    published: page.published?.trim() ?? "",
    domain: page.domain || final.hostname.replace(/^www\./, ""),
    favicon: page.favicon ? new URL(page.favicon, final).href : "",
    wordCount: page.wordCount ?? 0,
    markdown,
  };
}
