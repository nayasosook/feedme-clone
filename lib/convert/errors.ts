export type ConvertErrorCode =
  | "EMPTY_URL"
  | "INVALID_URL"
  | "BLOCKED_ADDRESS"
  | "FETCH_FAILED"
  | "NOT_HTML"
  | "EMPTY_CONTENT";

export class ConvertError extends Error {
  constructor(
    readonly code: ConvertErrorCode,
    message: string
  ) {
    super(message);
    this.name = "ConvertError";
  }
}

export const URL_MESSAGES = {
  empty: "변환할 페이지 URL을 입력해 주세요.",
  invalid: "주소 형식이 올바르지 않아요. https:// 로 시작하는 전체 주소를 넣어 주세요.",
} as const;
