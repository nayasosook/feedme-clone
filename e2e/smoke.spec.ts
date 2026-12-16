import { expect, test } from "@playwright/test";

test("홈 화면이 열리고 URL 입력과 3단계 안내가 보인다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/feedme/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Markdown"
  );
  await expect(
    page.getByRole("textbox", { name: "변환할 페이지 URL" })
  ).toBeVisible();
  await expect(page.getByText("3. 넘기기")).toBeVisible();
});

test("내부 주소는 서버가 요청하지 않고 경고를 보여 준다", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("textbox", { name: "변환할 페이지 URL" })
    .fill("http://127.0.0.1:3000/");
  await page.getByRole("button", { name: "변환" }).click();

  await expect(page.getByText("변환할 수 없는 주소예요")).toBeVisible();
});
