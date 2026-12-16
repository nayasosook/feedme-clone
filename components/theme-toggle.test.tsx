import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";

import { ThemeToggle } from "@/components/theme-toggle";

afterEach(() => {
  document.documentElement.classList.remove("dark");
  localStorage.clear();
});

test("토글하면 dark 클래스가 붙고 선택이 localStorage에 남는다", async () => {
  const user = userEvent.setup();
  render(<ThemeToggle />);

  await user.click(screen.getByRole("button", { name: "다크 모드로 전환" }));

  expect(document.documentElement).toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(screen.getByRole("button", { name: "라이트 모드로 전환" })).toBeInTheDocument();
});

test("다시 토글하면 라이트로 돌아가고 그 선택도 남는다", async () => {
  const user = userEvent.setup();
  document.documentElement.classList.add("dark");
  render(<ThemeToggle />);

  await user.click(screen.getByRole("button", { name: "라이트 모드로 전환" }));

  expect(document.documentElement).not.toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe("light");
});
