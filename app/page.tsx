import { Converter } from "@/components/converter";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-16 break-keep sm:px-6">
      <header className="flex items-center justify-between py-3 sm:py-4">
        <div className="flex items-center gap-2 font-semibold">
          <span className="grid size-6.5 place-items-center rounded-md bg-primary font-mono text-xs text-primary-foreground">
            M↓
          </span>
          feedme
        </div>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col pt-4 sm:pt-8">
        <Converter />
      </main>
    </div>
  );
}
