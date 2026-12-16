import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";
import { Toaster } from "@/components/ui/toast";

const MARKDOWN = "## 첫 번째 섹션\n\n본문 문장입니다.\n\n| 열 | 값 |\n| --- | --- |\n| a | 1 |\n";

const OK = {
  ok: true,
  title: "File over app",
  author: "Steph Ango",
  published: "2023-07-01",
  domain: "stephango.com",
  favicon: "",
  wordCount: 1234,
  markdown: MARKDOWN,
};

let fetchMock: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;
let openMock: ReturnType<typeof vi.fn>;

function respond(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

function setup() {
  const user = userEvent.setup();
  // userEvent.setup()이 자체 클립보드 대역을 깔기 때문에 그 뒤에 덮어쓴다.
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(
    <Toaster>
      <Converter />
    </Toaster>
  );
  return user;
}

async function convert(user: ReturnType<typeof userEvent.setup>, url = "https://stephango.com/file-over-app") {
  await user.type(screen.getByRole("textbox", { name: "변환할 페이지 URL" }), url);
  await user.click(screen.getByRole("button", { name: "변환" }));
}

async function pickPrompt(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("combobox", { name: "프롬프트" }));
  await user.click(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  fetchMock = vi.fn(() => respond(OK));
  vi.stubGlobal("fetch", fetchMock);
  writeText = vi.fn(() => Promise.resolve());
  openMock = vi.fn(() => null);
  vi.stubGlobal("open", openMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Converter", () => {
  test("변환 전에는 붙여넣기 → 변환 → 넘기기 3단계 안내만 보인다", () => {
    setup();
    expect(screen.getByText("1. 붙여넣기")).toBeInTheDocument();
    expect(screen.getByText("2. 변환")).toBeInTheDocument();
    expect(screen.getByText("3. 넘기기")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  test("URL을 변환하면 도메인, 제목, 저자, 단어 수와 렌더링된 본문을 보여 준다", async () => {
    const user = setup();
    await convert(user);

    expect(await screen.findByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByText("stephango.com")).toBeInTheDocument();
    expect(screen.getByText("Steph Ango")).toBeInTheDocument();
    expect(screen.getByText(/1,234/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "첫 번째 섹션" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("1. 붙여넣기")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/convert",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ url: "https://stephango.com/file-over-app" }) })
    );
  });

  test("Enter로도 변환을 실행한다", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox", { name: "변환할 페이지 URL" }), "https://a.example/x{Enter}");
    expect(await screen.findByRole("toolbar", { name: "내보내기" })).toBeInTheDocument();
  });

  test("변환 중에는 입력과 버튼을 잠그고 같은 요청을 다시 보내지 않는다", async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (finish = r)));
    const user = setup();
    await convert(user);

    expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "변환" })).toBeDisabled();
    expect(screen.getByLabelText("변환 중")).toHaveAttribute("aria-busy", "true");
    await user.keyboard("{Enter}");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    finish(new Response(JSON.stringify(OK)));
    expect(await screen.findByRole("toolbar", { name: "내보내기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변환" })).toBeEnabled();
  });

  test("한 번의 동작 안에서 변환이 두 번 요청돼도 서버에는 한 번만 보낸다", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox", { name: "변환할 페이지 URL" }), "https://a.example/x");
    const form = screen.getByRole("textbox", { name: "변환할 페이지 URL" }).closest("form")!;

    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });

    await screen.findByRole("toolbar", { name: "내보내기" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("저자와 게시일이 없으면 그 항목만 빼고 나머지는 보여 준다", async () => {
    fetchMock.mockImplementationOnce(() =>
      respond({ ...OK, title: "Clipboard: writeText()", domain: "developer.mozilla.org", author: "", published: "", wordCount: 864 })
    );
    const user = setup();
    await convert(user, "https://developer.mozilla.org/x");

    expect(await screen.findByRole("heading", { name: "Clipboard: writeText()" })).toBeInTheDocument();
    expect(screen.getByText("developer.mozilla.org")).toBeInTheDocument();
    expect(screen.getByText(/864/)).toBeInTheDocument();
    expect(screen.queryByText("Steph Ango")).not.toBeInTheDocument();
  });

  describe("입력 오류", () => {
    test("빈 URL은 서버로 보내지 않고 입력창 아래에 알린다", async () => {
      const user = setup();
      await user.click(screen.getByRole("button", { name: "변환" }));

      expect(screen.getByText("변환할 페이지 URL을 입력해 주세요.")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toHaveAttribute("aria-invalid", "true");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    test("형식이 틀린 URL은 서버로 보내지 않고 입력창 아래에 알리며 입력값을 유지한다", async () => {
      const user = setup();
      await convert(user, "ftp://example.com/x");

      expect(screen.getByText(/주소 형식이 올바르지 않아요/)).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toHaveValue("ftp://example.com/x");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    test("다시 입력하기 시작하면 오류 표시가 사라진다", async () => {
      const user = setup();
      await user.click(screen.getByRole("button", { name: "변환" }));
      await user.type(screen.getByRole("textbox", { name: "변환할 페이지 URL" }), "h");
      expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).not.toHaveAttribute("aria-invalid", "true");
    });
  });

  describe("서버 오류", () => {
    test.each([
      ["BLOCKED_ADDRESS", 403, "내부 주소는 가져오지 않습니다."],
      ["FETCH_FAILED", 502, "사이트가 오류 응답(HTTP 403)을 보냈습니다."],
      ["NOT_HTML", 422, "HTML 페이지가 아닙니다."],
      ["EMPTY_CONTENT", 422, "읽을 본문이 비어 있습니다."],
    ])("%s는 경고 상자로 이유를 보여 주고 URL을 유지한다", async (code, status, message) => {
      fetchMock.mockImplementationOnce(() => respond({ ok: false, code, message }, status));
      const user = setup();
      await convert(user, "https://bad.example/x");

      const alert = await screen.findByRole("alert");
      expect(within(alert).getByText(message)).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toHaveValue("https://bad.example/x");
      expect(screen.getByRole("button", { name: "변환" })).toBeEnabled();
      expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    });

    test("네트워크가 끊겨 요청 자체가 실패해도 경고 상자를 보여 주고 멈추지 않는다", async () => {
      fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError("Failed to fetch")));
      const user = setup();
      await convert(user);

      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "변환" })).toBeEnabled();
    });

    test("서버 오류 뒤에 다시 변환하면 경고 상자가 사라지고 결과가 나온다", async () => {
      fetchMock.mockImplementationOnce(() => respond({ ok: false, code: "FETCH_FAILED", message: "실패" }, 502));
      const user = setup();
      await convert(user);
      await screen.findByRole("alert");

      await user.click(screen.getByRole("button", { name: "변환" }));
      expect(await screen.findByRole("toolbar", { name: "내보내기" })).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("내보내기", () => {
    test("복사하기는 프롬프트를 골라도 Markdown 원문만 클립보드에 넣고 알린다", async () => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "요약해줘");

      await user.click(screen.getByRole("button", { name: "Markdown 복사" }));

      expect(writeText).toHaveBeenCalledWith(MARKDOWN);
      expect(await screen.findByText("Markdown을 복사했어요")).toBeInTheDocument();
    });

    test("클립보드 쓰기가 실패하면 복사했다고 하지 않고 실패를 알린다", async () => {
      writeText.mockImplementationOnce(() => Promise.reject(new Error("denied")));
      const user = setup();
      await convert(user);
      await user.click(await screen.findByRole("button", { name: "Markdown 복사" }));

      expect(await screen.findByText("복사하지 못했어요")).toBeInTheDocument();
      expect(screen.queryByText("Markdown을 복사했어요")).not.toBeInTheDocument();
    });

    test(".md 다운로드는 Markdown 원문을 .md 파일로 저장한다", async () => {
      const created: Blob[] = [];
      URL.createObjectURL = vi.fn((blob: Blob) => {
        created.push(blob);
        return "blob:fake";
      });
      URL.revokeObjectURL = vi.fn();
      const clicks: HTMLAnchorElement[] = [];
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(function (this: HTMLAnchorElement) {
          clicks.push(this);
        });

      const user = setup();
      await convert(user);
      await user.click(await screen.findByRole("button", { name: ".md 다운로드" }));

      expect(clicks).toHaveLength(1);
      expect(clicks[0].download).toBe("File-over-app.md");
      expect(await created[0].text()).toBe(MARKDOWN);
      click.mockRestore();
    });

    test.each([
      ["Claude", "https://claude.ai/new"],
      ["ChatGPT", "https://chatgpt.com/"],
    ])("프롬프트 요약해줘를 고르고 %s로 열면 프롬프트, 빈 줄, 본문 순서로 복사하고 새 탭을 연다", async (name, href) => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "요약해줘");

      await user.click(screen.getByRole("button", { name: `${name}로 열기` }));

      await waitFor(() => expect(writeText).toHaveBeenCalledWith(`요약해줘\n\n${MARKDOWN}`));
      expect(openMock).toHaveBeenCalledWith(href, "_blank", "noopener,noreferrer");
      expect(await screen.findByText(/Ctrl/)).toBeInTheDocument();
    });

    test("프롬프트 없음이면 본문만 복사한다", async () => {
      const user = setup();
      await convert(user);
      await user.click(await screen.findByRole("button", { name: "Claude로 열기" }));

      await waitFor(() => expect(writeText).toHaveBeenCalledWith(MARKDOWN));
      expect(openMock).toHaveBeenCalledTimes(1);
    });

    test("클립보드 쓰기가 실패하면 실패를 알리고 붙여넣기 안내는 하지 않는다", async () => {
      writeText.mockImplementationOnce(() => Promise.reject(new Error("denied")));
      const user = setup();
      await convert(user);
      await user.click(await screen.findByRole("button", { name: "Claude로 열기" }));

      expect(await screen.findByText("복사하지 못했어요")).toBeInTheDocument();
      expect(screen.queryByText(/Ctrl/)).not.toBeInTheDocument();
    });
  });

  describe("프롬프트 직접 입력", () => {
    test("직접 입력을 고르면 입력창이 열리고 입력한 문구가 클립보드 앞에 붙는다", async () => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "직접 입력…");

      await user.type(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" }), "핵심 3개만 뽑아줘");
      await user.click(screen.getByRole("button", { name: "Claude로 열기" }));

      await waitFor(() => expect(writeText).toHaveBeenCalledWith(`핵심 3개만 뽑아줘\n\n${MARKDOWN}`));
    });

    test("직접 입력이 선택된 채 비어 있으면 프롬프트 없음과 같게 동작한다", async () => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "직접 입력…");
      await user.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));

      await waitFor(() => expect(writeText).toHaveBeenCalledWith(MARKDOWN));
    });

    test("다른 항목으로 바꾸면 입력창이 닫힌다", async () => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "직접 입력…");
      expect(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" })).toBeInTheDocument();

      await pickPrompt(user, "쉽게 설명해줘");
      expect(screen.queryByRole("textbox", { name: "직접 입력한 프롬프트" })).not.toBeInTheDocument();
    });
  });

  describe("지우기", () => {
    test("입력창, 결과, 선택한 프롬프트와 직접 입력값을 모두 비운다", async () => {
      const user = setup();
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      await pickPrompt(user, "직접 입력…");
      await user.type(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" }), "비밀 문구");

      await user.click(screen.getByRole("button", { name: "지우기" }));

      expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toHaveValue("");
      expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
      expect(screen.getByText("1. 붙여넣기")).toBeInTheDocument();

      // 같은 문서를 다시 변환해도 이전 직접 입력값이 남아 있지 않다.
      await convert(user);
      await screen.findByRole("toolbar", { name: "내보내기" });
      expect(screen.getByRole("combobox", { name: "프롬프트" })).toHaveTextContent("없음");
      await pickPrompt(user, "직접 입력…");
      expect(screen.getByRole("textbox", { name: "직접 입력한 프롬프트" })).toHaveValue("");
    });

    test("오류 표시도 함께 지운다", async () => {
      fetchMock.mockImplementationOnce(() => respond({ ok: false, code: "FETCH_FAILED", message: "실패" }, 502));
      const user = setup();
      await convert(user);
      await screen.findByRole("alert");

      await user.click(screen.getByRole("button", { name: "지우기" }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    test("입력이 비어 있으면 지우기 버튼은 보이지 않는다", () => {
      setup();
      expect(screen.queryByRole("button", { name: "지우기" })).not.toBeInTheDocument();
    });
  });
});
