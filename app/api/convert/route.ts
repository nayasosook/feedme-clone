import { lookup } from "node:dns/promises";

import { convertUrl } from "@/lib/convert/convert-url";
import { ConvertError, type ConvertErrorCode } from "@/lib/convert/errors";

const STATUS: Record<ConvertErrorCode, number> = {
  EMPTY_URL: 400,
  INVALID_URL: 400,
  BLOCKED_ADDRESS: 403,
  FETCH_FAILED: 502,
  NOT_HTML: 422,
  EMPTY_CONTENT: 422,
};

export async function POST(request: Request): Promise<Response> {
  let url = "";
  try {
    const body = await request.json();
    if (typeof body?.url === "string") url = body.url;
  } catch {
    // 본문이 JSON이 아니면 빈 URL과 같게 다룬다.
  }

  try {
    const result = await convertUrl(url, {
      fetch,
      lookup: async (hostname) =>
        (await lookup(hostname, { all: true })).map((entry) => entry.address),
      timeoutMs: 10_000,
      maxBytes: 5 * 1024 * 1024,
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ConvertError) {
      return Response.json(
        { ok: false, code: error.code, message: error.message },
        { status: STATUS[error.code] }
      );
    }
    return Response.json(
      { ok: false, code: "FETCH_FAILED", message: "변환 중 알 수 없는 오류가 났습니다." },
      { status: 500 }
    );
  }
}
