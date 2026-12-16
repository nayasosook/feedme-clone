"use client";

import { CopyIcon, DownloadIcon, ExternalLinkIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LLM_TARGETS, PRESET_PROMPTS, type LlmTarget } from "@/lib/export";

export const NO_PROMPT = "none";
export const CUSTOM_PROMPT = "custom";

const PROMPT_ITEMS = [
  { value: NO_PROMPT, label: "없음" },
  ...PRESET_PROMPTS.map((value) => ({ value, label: value })),
  { value: CUSTOM_PROMPT, label: "직접 입력…" },
];

type Props = {
  prompt: string;
  customPrompt: string;
  onPromptChange: (value: string) => void;
  onCustomPromptChange: (value: string) => void;
  onCopy: () => void;
  onDownload: () => void;
  onOpenLlm: (target: LlmTarget) => void;
};

export function ExportToolbar({
  prompt,
  customPrompt,
  onPromptChange,
  onCustomPromptChange,
  onCopy,
  onDownload,
  onOpenLlm,
}: Props) {
  return (
    <div
      role="toolbar"
      aria-label="내보내기"
      className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-y bg-card px-4 py-2 sm:px-6"
    >
      <Button variant="outline" size="sm" aria-label="Markdown 복사" onClick={onCopy} className="max-sm:w-8.5">
        <CopyIcon data-icon="inline-start" />
        <span className="max-sm:hidden">복사</span>
      </Button>
      <Button variant="outline" size="sm" aria-label=".md 다운로드" onClick={onDownload} className="max-sm:w-8.5">
        <DownloadIcon data-icon="inline-start" />
        <span className="max-sm:hidden">.md</span>
      </Button>

      <div className="flex-1 max-sm:hidden" />

      <div className="flex items-center gap-2 max-sm:order-first max-sm:basis-full">
        <span className="text-sm text-muted-foreground max-sm:hidden" aria-hidden="true">
          프롬프트
        </span>
        <Select
          value={prompt}
          items={PROMPT_ITEMS}
          onValueChange={(value) => onPromptChange(value as string)}
        >
          <SelectTrigger size="sm" aria-label="프롬프트" className="max-sm:w-full sm:min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {PROMPT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {(Object.keys(LLM_TARGETS) as LlmTarget[]).map((target) => (
        <Button
          key={target}
          variant="outline"
          size="sm"
          aria-label={`${LLM_TARGETS[target].label}로 열기`}
          onClick={() => onOpenLlm(target)}
          className="max-sm:flex-1"
        >
          <ExternalLinkIcon data-icon="inline-start" />
          <span>
            {LLM_TARGETS[target].label}
            <span className="max-sm:hidden">로 열기</span>
          </span>
        </Button>
      ))}

      {prompt === CUSTOM_PROMPT && (
        <Input
          aria-label="직접 입력한 프롬프트"
          placeholder="예: 핵심 주장 3개와 반론을 정리해줘"
          value={customPrompt}
          onChange={(event) => onCustomPromptChange(event.target.value)}
          autoFocus
          className="basis-full"
        />
      )}
    </div>
  );
}
