import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// 표와 코드 블록처럼 넓은 요소는 그 요소 안에서만 가로로 스크롤한다.
/* eslint-disable @typescript-eslint/no-unused-vars -- react-markdown이 넘기는 node를 DOM에 흘리지 않으려고 꺼낸다. */
export function MarkdownView({ markdown }: { markdown: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ node, ...props }) => (
            <div className="overflow-x-auto">
              <table {...props} />
            </div>
          ),
          a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
