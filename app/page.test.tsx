import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import Home from "@/app/page";

test("홈 화면은 서비스 이름, 다크 모드 토글, URL 입력, 3단계 안내를 한 화면에 보여준다", () => {
  render(<Home />);

  expect(screen.getByText("feedme")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "다크 모드로 전환" })).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 1, name: "웹 페이지를 LLM이 읽기 좋은 Markdown으로" })
  ).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "변환할 페이지 URL" })).toBeInTheDocument();
  expect(screen.getByText("3. 넘기기")).toBeInTheDocument();
});
