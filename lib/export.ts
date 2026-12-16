export const PRESET_PROMPTS = ["요약해줘", "한국어로 번역해줘", "쉽게 설명해줘"] as const;

export const LLM_TARGETS = {
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com/" },
  claude: { label: "Claude", url: "https://claude.ai/new" },
} as const;

export type LlmTarget = keyof typeof LLM_TARGETS;

/** 프롬프트가 있으면 본문 앞에 빈 줄 하나를 두고 붙인다. 본문은 자르지 않는다. */
export function buildLlmText(prompt: string, markdown: string): string {
  const trimmed = prompt.trim();
  return trimmed ? `${trimmed}\n\n${markdown}` : markdown;
}

export function downloadFilename(title: string, domain: string): string {
  const base = title
    .replace(/[\\/:*?"<>|]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `${base || domain}.md`;
}
