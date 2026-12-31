import { Download, Moon, Sun, Youtube } from "lucide-react";
import { Tooltip } from "@/components/ui";
import { formatSpeed } from "@/lib/utils";
import type { EngineStatus, NavId } from "@/types";

type Props = {
  pageTitle: string;
  pageBody: string;
  theme: "dark" | "light";
  activeCount: number;
  totalSpeed: number;
  engineStatus?: EngineStatus;
  onNavigate: (nav: NavId) => void;
  onToggleTheme: () => void;
};

export function Titlebar({
  pageTitle,
  pageBody,
  theme,
  activeCount,
  totalSpeed,
  engineStatus,
  onNavigate,
  onToggleTheme,
}: Props) {
  return (
    <header className="app-header" data-tauri-drag-region>
      <div className="min-w-0 flex-1" data-tauri-drag-region>
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--primary)]">
          <Youtube className="h-3.5 w-3.5 text-rose-500" />
          <span className="font-semibold">AtrisTube</span>
          <span className="text-[var(--muted-foreground)] opacity-60">•</span>
          <span className="text-[var(--muted-foreground)] truncate">{pageBody}</span>
        </div>
        <h1 className="text-[17px] font-bold text-[var(--foreground)] tracking-tight mt-0.5 truncate">
          {pageTitle}
        </h1>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Engine readiness pills */}
        {engineStatus && (
          <div className="hidden lg:flex items-center gap-2 mr-1">
            <Tooltip content={engineStatus.ytdlpReady ? `yt-dlp v${engineStatus.ytdlpVersion} hazır` : "yt-dlp bulunamadı"}>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface-raised)] text-[10px] font-medium">
                <span className={`w-1.5 h-1.5 rounded-full ${engineStatus.ytdlpReady ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`} />
                <span className="text-[var(--muted-foreground)]">yt-dlp</span>
              </div>
            </Tooltip>
            <Tooltip content={engineStatus.ffmpegReady ? `FFmpeg ${engineStatus.ffmpegVersion} hazır` : "FFmpeg bulunamadı (ses dönüştürme etkilenebilir)"}>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface-raised)] text-[10px] font-medium">
                <span className={`w-1.5 h-1.5 rounded-full ${engineStatus.ffmpegReady ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`} />
                <span className="text-[var(--muted-foreground)]">FFmpeg</span>
              </div>
            </Tooltip>
          </div>
        )}

        {/* Live transfer indicator */}
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={() => onNavigate("queue")}
            className="header-transfer"
            aria-label="Kuyruğu aç"
          >
            <div className="transfer-pulse">
              <Download className="h-3.5 w-3.5" />
            </div>
            <div>
              <b>{activeCount} aktif indirme</b>
              <small>{formatSpeed(totalSpeed)}</small>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate("queue")}
            className="hidden sm:flex items-center gap-2 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[12px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--border-hover)] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Kuyruk boş</span>
          </button>
        )}

        {/* Theme toggle */}
        <Tooltip content={theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Tema değiştir"
            className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--border-hover)] transition-colors"
          >
            {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-500" />}
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
