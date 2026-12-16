import { ConvertError } from "@/lib/convert/errors";
import { assertPublicUrl, type Lookup } from "@/lib/convert/url-guard";

export type FetchPageDeps = {
  fetch: typeof fetch;
  lookup: Lookup;
  timeoutMs: number;
  maxBytes: number;
};

const MAX_REDIRECTS = 5;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const tooLarge = () =>
  new ConvertError("FETCH_FAILED", "페이지가 너무 큽니다. 5MB 이하의 페이지만 변환할 수 있어요.");

function decode(buffer: Uint8Array, contentType: string): string {
  const charset = contentType.match(/charset=["']?([^;"'\s]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

async function readLimited(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get("content-length"));
  if (declared > maxBytes) throw tooLarge();
  if (!res.body) return "";

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decode(buffer, res.headers.get("content-type") ?? "");
}

export async function fetchPage(
  start: URL,
  deps: FetchPageDeps
): Promise<{ html: string; finalUrl: string }> {
  const signal = AbortSignal.timeout(deps.timeoutMs);
  let url = start;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicUrl(url, deps.lookup);

      const res = await deps.fetch(url.href, {
        redirect: "manual",
        signal,
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml" },
      });

      if (res.status >= 300 && res.status < 400 && res.headers.has("location")) {
        await res.body?.cancel();
        url = new URL(res.headers.get("location")!, url);
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new ConvertError("FETCH_FAILED", `사이트가 오류 응답(HTTP ${res.status})을 보냈습니다.`);
      }
      const type = res.headers.get("content-type") ?? "";
      if (!/^(text\/html|application\/xhtml\+xml)\b/i.test(type)) {
        await res.body?.cancel();
        throw new ConvertError("NOT_HTML", "HTML 페이지가 아닙니다.");
      }
      return { html: await readLimited(res, deps.maxBytes), finalUrl: url.href };
    }
    throw new ConvertError("FETCH_FAILED", "리다이렉트가 너무 많습니다.");
  } catch (error) {
    if (error instanceof ConvertError) throw error;
    if (signal.aborted) {
      throw new ConvertError("FETCH_FAILED", "응답 시간이 너무 오래 걸렸습니다.");
    }
    throw new ConvertError("FETCH_FAILED", "사이트에 연결하지 못했습니다.");
  }
}
