"use client";

import {
  ArrowRightIcon,
  CircleAlertIcon,
  GlobeIcon,
  LockIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import { ExportToolbar, CUSTOM_PROMPT, NO_PROMPT } from "@/components/export-toolbar";
import { MarkdownView } from "@/components/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ConvertResult } from "@/lib/convert/convert-url";
import type { ConvertErrorCode } from "@/lib/convert/errors";
import { URL_MESSAGES } from "@/lib/convert/errors";
import { parseConvertUrl } from "@/lib/convert/url-guard";
import { buildLlmText, downloadFilename, LLM_TARGETS, type LlmTarget } from "@/lib/export";

type Phase = "idle" | "loading" | "done";
type ApiError = { code: ConvertErrorCode | "NETWORK"; message: string };

const ALERT_TITLES: Record<ApiError["code"], string> = {
  EMPTY_URL: "URL을 확인해 주세요",
  INVALID_URL: "URL을 확인해 주세요",
  BLOCKED_ADDRESS: "변환할 수 없는 주소예요",
  FETCH_FAILED: "페이지를 가져오지 못했어요",
  NOT_HTML: "HTML 페이지가 아니에요",
  EMPTY_CONTENT: "본문을 찾지 못했어요",
  NETWORK: "서버에 연결하지 못했어요",
};

const ALERT_HINTS: Partial<Record<ApiError["code"], string>> = {
  BLOCKED_ADDRESS: " 인터넷에 공개된 페이지 주소를 넣어 주세요.",
  FETCH_FAILED: " 로그인이 필요하거나 자동 요청을 막는 페이지일 수 있어요. 주소를 확인하고 다시 시도해 주세요.",
  NOT_HTML: " 웹 페이지(HTML) 주소를 넣어 주세요.",
  EMPTY_CONTENT: " 자바스크립트로 내용을 그리는 페이지는 변환되지 않을 수 있어요.",
  NETWORK: " 네트워크 연결을 확인하고 다시 시도해 주세요.",
};

function formatPublished(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

function Favicon({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <GlobeIcon className="size-4" aria-hidden="true" />;
  return (
    // 임의 도메인의 파비콘이라 next/image의 도메인 허용 목록을 쓸 수 없다.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={16} height={16} className="size-4 rounded-sm" onError={() => setFailed(true)} />
  );
}

function ResultSkeleton() {
  return (
    <Card aria-busy="true" aria-label="변환 중" className="gap-0 py-0">
      <CardHeader className="gap-3 px-4 py-5 sm:px-6">
        <Skeleton className="h-3.5 w-30" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-3.5 w-50" />
      </CardHeader>
      <div className="flex items-center justify-between gap-2 border-y px-4 py-2 sm:px-6">
        <Skeleton className="h-8 w-38" />
        <Skeleton className="h-8 w-60 max-w-full" />
      </div>
      <div className="flex flex-col gap-2.5 px-4 py-5 sm:px-6">
        <Skeleton className="h-3.5" />
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="mb-4 h-3.5 w-3/5" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-10/12" />
        <Skeleton className="h-3.5 w-2/5" />
      </div>
    </Card>
  );
}

export function Converter() {
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [fieldError, setFieldError] = useState("");
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [prompt, setPrompt] = useState(NO_PROMPT);
  const [customPrompt, setCustomPrompt] = useState("");

  const busy = phase === "loading";
  // state는 다음 렌더 뒤에야 바뀌므로, 같은 틱의 중복 제출은 ref로 막는다.
  const inFlight = useRef(false);

  function activePrompt() {
    if (prompt === NO_PROMPT) return "";
    return prompt === CUSTOM_PROMPT ? customPrompt : prompt;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;

    setApiError(null);
    const parsed = parseConvertUrl(url);
    if (!parsed.ok) {
      setFieldError(URL_MESSAGES[parsed.reason]);
      return;
    }
    setFieldError("");
    setResult(null);
    setPhase("loading");
    inFlight.current = true;

    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        setResult(data);
        setPhase("done");
      } else {
        setApiError({ code: data.code, message: data.message });
        setPhase("idle");
      }
    } catch {
      setApiError({ code: "NETWORK", message: "요청을 보내지 못했습니다." });
      setPhase("idle");
    } finally {
      inFlight.current = false;
    }
  }

  function clearAll() {
    setUrl("");
    setPhase("idle");
    setResult(null);
    setFieldError("");
    setApiError(null);
    setPrompt(NO_PROMPT);
    setCustomPrompt("");
  }

  async function writeClipboard(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      toast.add({
        type: "error",
        title: "복사하지 못했어요",
        description: "브라우저가 클립보드 쓰기를 막았습니다. 권한을 확인하고 다시 시도해 주세요.",
      });
      return false;
    }
  }

  async function copyMarkdown() {
    if (!result) return;
    if (await writeClipboard(result.markdown)) {
      toast.add({
        type: "success",
        title: "Markdown을 복사했어요",
        description: "프롬프트 없이 본문만 복사했습니다.",
      });
    }
  }

  function downloadMarkdown() {
    if (!result) return;
    const blob = new Blob([result.markdown], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = downloadFilename(result.title, result.domain);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(href);
    toast.add({ type: "success", title: "파일을 저장했어요", description: anchor.download });
  }

  async function openLlm(target: LlmTarget) {
    if (!result) return;
    const text = buildLlmText(activePrompt(), result.markdown);
    // 클릭 직후 같은 동작 안에서 복사를 시작하고 새 탭을 연다.
    // 새 탭으로 포커스가 넘어간 뒤에는 클립보드 쓰기가 거절될 수 있어 복사를 먼저 건다.
    const copied = writeClipboard(text);
    window.open(LLM_TARGETS[target].url, "_blank", "noopener,noreferrer");
    if (await copied) {
      toast.add({
        type: "success",
        title: `${LLM_TARGETS[target].label} 새 탭을 열었어요`,
        description: `${
          activePrompt().trim() ? "프롬프트와 본문을" : "본문을"
        } 클립보드에 복사했습니다. 새 탭의 입력창에서 Ctrl+V로 붙여넣으세요.`,
      });
    }
  }

  const BlockedIcon = apiError?.code === "BLOCKED_ADDRESS" ? LockIcon : CircleAlertIcon;

  return (
    <div className="flex flex-col gap-8">
      <section className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <div className="flex flex-col gap-2 text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            웹 페이지를 LLM이 읽기 좋은 Markdown으로
          </h1>
          <p className="text-muted-foreground text-pretty">
            URL을 붙여넣으면 광고와 메뉴를 걷어 낸 본문만 뽑아 드립니다. 복사하거나 ChatGPT·Claude로 바로 넘기세요.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
          <Field data-invalid={fieldError ? true : undefined}>
            <div className="flex gap-2">
              <InputGroup className="h-10 flex-1">
                <InputGroupInput
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://example.com/article"
                  aria-label="변환할 페이지 URL"
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby="url-message"
                  readOnly={busy}
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value);
                    setFieldError("");
                  }}
                />
                {url && !busy && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton size="icon-xs" aria-label="지우기" title="지우기" onClick={clearAll}>
                      <XIcon />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
              <Button type="submit" size="lg" aria-label="변환" disabled={busy} className="max-sm:w-10">
                {busy ? <Spinner data-icon="inline-start" /> : <ArrowRightIcon data-icon="inline-start" />}
                <span className="max-sm:hidden">{busy ? "변환 중…" : "변환"}</span>
              </Button>
            </div>
            <p
              id="url-message"
              className={fieldError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            >
              {fieldError || "http:// 또는 https:// 로 시작하는 공개 페이지 주소를 넣어 주세요."}
            </p>
          </Field>
        </form>

        {apiError && (
          <Alert variant="destructive">
            <BlockedIcon />
            <AlertTitle>{ALERT_TITLES[apiError.code]}</AlertTitle>
            <AlertDescription>
              <span>{apiError.message}</span>
              <span>{ALERT_HINTS[apiError.code]}</span>
            </AlertDescription>
          </Alert>
        )}
      </section>

      {phase === "idle" && (
        <Empty className="mx-auto w-full max-w-2xl border border-dashed">
          <EmptyHeader>
            <EmptyTitle className="sr-only">사용 방법</EmptyTitle>
            <EmptyDescription className="sr-only">세 단계로 사용합니다.</EmptyDescription>
          </EmptyHeader>
          <ol className="grid w-full gap-3 sm:grid-cols-3">
            {[
              ["1. 붙여넣기", "읽고 싶은 글의 주소"],
              ["2. 변환", "본문만 Markdown으로"],
              ["3. 넘기기", "복사·다운로드·LLM으로 열기"],
            ].map(([title, desc]) => (
              <li key={title} className="flex flex-col items-center gap-1 rounded-lg border border-dashed p-3.5 text-sm">
                <b className="font-medium text-foreground">{title}</b>
                <span className="text-muted-foreground">{desc}</span>
              </li>
            ))}
          </ol>
        </Empty>
      )}

      {busy && <ResultSkeleton />}

      {phase === "done" && result && (
        <Card className="gap-0 overflow-visible py-0">
          <CardHeader className="gap-1.5 px-4 py-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Favicon src={result.favicon} />
              <span>{result.domain}</span>
            </div>
            <h2 className="font-heading text-xl leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
              {result.title || result.domain}
            </h2>
            <p className="flex flex-wrap gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
              {result.author && <span className="font-medium text-foreground">{result.author}</span>}
              {result.published && <span>{formatPublished(result.published)}</span>}
              <span>단어 {result.wordCount.toLocaleString("ko-KR")}개</span>
            </p>
          </CardHeader>
          <ExportToolbar
            prompt={prompt}
            customPrompt={customPrompt}
            onPromptChange={setPrompt}
            onCustomPromptChange={setCustomPrompt}
            onCopy={copyMarkdown}
            onDownload={downloadMarkdown}
            onOpenLlm={openLlm}
          />
          <div className="px-4 py-5 sm:px-6 sm:pb-7">
            <MarkdownView markdown={result.markdown} />
          </div>
        </Card>
      )}
    </div>
  );
}
