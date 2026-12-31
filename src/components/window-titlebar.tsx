import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import { isNativeRuntime } from "@/lib/native";

type Props = {
  resolvedTheme: "dark" | "light";
};

export function WindowTitlebar({ resolvedTheme }: Props) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isNativeRuntime()) return;
    const win = getCurrentWindow();
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    win
      .isMaximized()
      .then((val) => {
        if (!cancelled) setIsMaximized(val);
      })
      .catch(() => undefined);

    win
      .onResized(() => {
        win
          .isMaximized()
          .then((val) => {
            if (!cancelled) setIsMaximized(val);
          })
          .catch(() => undefined);
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const handleMinimize = () => {
    if (!isNativeRuntime()) return;
    getCurrentWindow().minimize().catch(console.error);
  };

  const handleToggleMaximize = () => {
    if (!isNativeRuntime()) return;
    getCurrentWindow().toggleMaximize().catch(console.error);
  };

  const handleClose = () => {
    if (!isNativeRuntime()) return;
    getCurrentWindow().close().catch(console.error);
  };

  return (
    <div
      data-tauri-drag-region
      onDoubleClick={handleToggleMaximize}
      className="h-10 w-full shrink-0 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] select-none z-40"
    >
      {/* Left: Brand Logo + Name */}
      <div
        data-tauri-drag-region
        className="flex items-center gap-2.5 pl-3.5 pr-4 h-full"
      >
        <img
          src={
            resolvedTheme === "light"
              ? "/atris-tube-logo-light.svg"
              : "/atris-tube-logo-dark.svg"
          }
          alt="AtrisTube"
          className="h-5 w-5 shrink-0 pointer-events-none"
        />
        <span
          data-tauri-drag-region
          className="text-xs font-bold tracking-wide text-[var(--foreground)]"
        >
          AtrisTube
        </span>
        <span
          data-tauri-drag-region
          className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/20 leading-none"
        >
          OSS
        </span>
      </div>

      {/* Center Drag Region */}
      <div data-tauri-drag-region className="flex-1 h-full" />

      {/* Right: Window Controls */}
      <div className="flex items-center h-full">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Küçült"
          title="Küçült"
          className="h-full w-11 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] transition-colors"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleToggleMaximize}
          aria-label={isMaximized ? "Önceki Boyut" : "Ekranı Kapla"}
          title={isMaximized ? "Önceki Boyut" : "Ekranı Kapla"}
          className="h-full w-11 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] transition-colors"
        >
          {isMaximized ? (
            <Copy className="h-3 w-3 -scale-x-100" />
          ) : (
            <Square className="h-3 w-3" />
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Kapat"
          title="Kapat"
          className="h-full w-11 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:bg-[#e81123] hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
