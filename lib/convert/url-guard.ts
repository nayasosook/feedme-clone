import { ConvertError } from "@/lib/convert/errors";

export type Lookup = (hostname: string) => Promise<string[]>;

export function parseConvertUrl(
  input: string
): { ok: true; url: URL } | { ok: false; reason: "empty" | "invalid" } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, reason: "invalid" };
    }
    return { ok: true, url };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

function isBlockedIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isBlockedIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIPv4(mapped[1]);
  // new URL()이 ::ffff:7f00:1 같은 16진 표기로 정규화하는 경우
  const mappedHex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isBlockedIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return (
    lower === "::" ||
    lower === "::1" ||
    /^fe[89ab]/.test(lower) || // fe80::/10 링크 로컬
    /^f[cd]/.test(lower) // fc00::/7 고유 로컬
  );
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

function isBlockedIp(ip: string): boolean {
  if (IPV4.test(ip)) return isBlockedIPv4(ip);
  if (ip.includes(":")) return isBlockedIPv6(ip);
  return true; // 알 수 없는 형식은 막는다
}

function blocked(): ConvertError {
  return new ConvertError(
    "BLOCKED_ADDRESS",
    "localhost나 사내망 같은 내부 주소는 가져오지 않습니다."
  );
}

/**
 * 서버가 요청해도 되는 공개 주소인지 확인한다. 리다이렉트 한 번마다 호출한다.
 */
export async function assertPublicUrl(url: URL, lookup: Lookup): Promise<void> {
  // URL이 10진/16진 표기를 점 표기로 정규화해 주므로 hostname만 보면 된다.
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

  if (hostname === "localhost" || hostname.endsWith(".localhost")) throw blocked();

  if (IPV4.test(hostname) || hostname.includes(":")) {
    if (isBlockedIp(hostname)) throw blocked();
    return;
  }

  let addresses: string[];
  try {
    addresses = await lookup(hostname);
  } catch {
    throw new ConvertError("FETCH_FAILED", "주소를 찾지 못했습니다.");
  }
  if (addresses.length === 0) {
    throw new ConvertError("FETCH_FAILED", "주소를 찾지 못했습니다.");
  }
  if (addresses.some(isBlockedIp)) throw blocked();
}
