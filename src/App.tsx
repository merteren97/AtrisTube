import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import {
  Compass,
  Download,
  ListVideo,
  Library,
  Settings as SettingsIcon,
  CheckCircle2,
  AlertCircle,
  Info,
  Loader2,
  X,
  Activity,
  HardDrive,
} from "lucide-react";
import { api, subscribeNativeEvents } from "@/lib/native";
import { Titlebar } from "@/components/titlebar";
import { WindowTitlebar } from "@/components/window-titlebar";
import { DiscoverScreen } from "@/screens/discover-screen";
import { QueueScreen } from "@/screens/queue-screen";
import { LibraryScreen } from "@/screens/library-screen";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { SettingsScreen } from "@/screens/settings-screen";
import type {
  AppSettings,
  EngineStatus,
  EnqueuePayload,
  HistoryItem,
  NavId,
  QueueItem,
  QueueProgressEvent,
} from "@/types";
import { formatSpeed } from "@/lib/utils";

type ToastTone = "success" | "danger" | "info";

interface Toast {
  id: string;
  msg: string;
  tone: ToastTone;
}

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function getSystemTheme(): "dark" | "light" {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
    return "light";
  }
  return "dark";
}

const NAV_METADATA: Record<NavId, { title: string; desc: string }> = {
  discover: {
    title: "YouTube Keşfet & İndir",
    desc: "API anahtarsız yüksek hızlı YouTube araması, tekil ve toplu medya dönüştürme stüdyosu",
  },
  queue: {
    title: "İndirme Kuyruğu & Görevler",
    desc: "Eşzamanlı indirme kuyruğu, gerçek zamanlı hız, ETA ve duraklat/devam motoru",
  },
  playlists: {
    title: "Oynatma Listesi İndirici",
    desc: "YouTube oynatma listelerini tek tıkla tara, seç ve toplu olarak MP4/MP3 formatında indir",
  },
  library: {
    title: "İndirilenler & Arşiv",
    desc: "Tamamlanan tüm video ve müziklerin yerel kütüphanesi",
  },
  settings: {
    title: "Uygulama & Motor Ayarları",
    desc: "İndirme yolları, varsayılan formatlar, eşzamanlılık ve yt-dlp/ffmpeg motor durumu",
  },
};

export default function App() {
  const [currentNav, setCurrentNav] = useState<NavId>("discover");
  const [themePref, setThemePref] = useState<"dark" | "light" | "system">(() => {
    const saved = localStorage.getItem("atristube_theme");
    return saved === "light" || saved === "system" || saved === "dark" ? saved : "dark";
  });
  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">(() =>
    themePref === "system" ? getSystemTheme() : themePref
  );

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | undefined>(undefined);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const completedCountRef = useRef<number>(0);

  // Toast notifications with timer cleanup
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const removeToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (msg: string, tone: ToastTone = "success") => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, msg, tone }]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  // Resolve and apply active theme from settings / preference
  useEffect(() => {
    const updateTheme = () => {
      const next = themePref === "system" ? getSystemTheme() : themePref;
      setResolvedTheme(next);
    };

    updateTheme();

    if (themePref !== "system" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => updateTheme();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [themePref]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", resolvedTheme);
    if (resolvedTheme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
    localStorage.setItem("atristube_theme", themePref);
  }, [resolvedTheme, themePref]);

  // Sync theme preference when settings load or update
  useEffect(() => {
    if (settings?.theme) {
      setThemePref(settings.theme);
    }
  }, [settings?.theme]);

  const toggleTheme = useCallback(() => {
    const next: "dark" | "light" = resolvedTheme === "dark" ? "light" : "dark";
    setThemePref(next);
    if (settings) {
      const updated = { ...settings, theme: next };
      setSettings(updated);
      api.saveSettings(updated).catch((err) => {
        console.error("Theme persist failed:", err);
      });
    }
  }, [resolvedTheme, settings]);

  // Bootstrap app state
  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setSettings(data.settings);
      setEngineStatus(data.engineStatus);
      setQueue(data.queue);
      completedCountRef.current = data.queue.filter((i) => i.status === "completed").length;
      setHistory(data.history);
    } catch (err: unknown) {
      console.error("Bootstrap failed:", err);
      addToast(`Uygulama başlatılırken hata oluştu: ${formatError(err)}`, "danger");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Silent background check for app updates on startup
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .checkAppUpdate()
        .then((info) => {
          if (!cancelled && info.configured && info.updateAvailable && info.latestVersion) {
            addToast(
              `AtrisTube v${info.latestVersion} mevcut! Ayarlar > Uygulama Güncellemeleri bölümünden güncelleyebilirsiniz.`,
              "info"
            );
          }
        })
        .catch(() => undefined);
    }, 3500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addToast]);

  // Subscribe to real-time events (StrictMode-safe)
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    subscribeNativeEvents({
      onQueueProgress: (event: QueueProgressEvent) => {
        if (cancelled) return;
        setQueue((prev) =>
          prev.map((item) => {
            if (item.id === event.id) {
              return {
                ...item,
                status: event.status,
                downloadedBytes: event.downloadedBytes,
                totalBytes: event.totalBytes,
                speedBps: event.speedBps,
                etaSeconds: event.etaSeconds,
                currentPhase: event.currentPhase,
                error: event.error,
                destinationPath: event.destinationPath || item.destinationPath,
              };
            }
            return item;
          })
        );
      },
      onQueueUpdated: (updatedQueue: QueueItem[]) => {
        if (cancelled) return;
        setQueue(updatedQueue);
        const nextCompleted = updatedQueue.filter((i) => i.status === "completed").length;
        if (nextCompleted > completedCountRef.current) {
          api
            .getHistory()
            .then((items) => {
              if (!cancelled) setHistory(items);
            })
            .catch(console.error);
        }
        completedCountRef.current = nextCompleted;
      },
    })
      .then((unsub) => {
        if (cancelled) {
          unsub();
        } else {
          cleanup = unsub;
        }
      })
      .catch(console.error);

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  // Active downloads metrics
  const activeDownloads = useMemo(() => {
    return queue.filter((i) => i.status === "downloading" || i.status === "processing");
  }, [queue]);

  const activeCount = activeDownloads.length;

  const totalSpeed = useMemo(() => {
    return activeDownloads.reduce((acc, curr) => acc + (curr.speedBps || 0), 0);
  }, [activeDownloads]);

  // Actions
  const handleEnqueueBatch = async (items: EnqueuePayload[]) => {
    try {
      const newItems = await api.enqueueDownloads(items);
      if (newItems.length > 0) {
        setQueue((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const uniqueNew = newItems.filter((item) => !existingIds.has(item.id));
          return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
        });
        addToast(`${newItems.length} adet medya indirme kuyruğuna eklendi!`, "success");
      } else {
        addToast("Seçili medya zaten indirme kuyruğunda.", "info");
      }
      setCurrentNav("queue");
    } catch (err: unknown) {
      addToast(`Kuyruğa eklenemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleStartQueue = async () => {
    try {
      await api.startQueue();
    } catch (err: unknown) {
      addToast(`Kuyruk başlatılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handlePauseItem = async (id: string) => {
    try {
      await api.pauseDownload(id);
    } catch (err: unknown) {
      addToast(`Duraklatılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handleResumeItem = async (id: string) => {
    try {
      await api.resumeDownload(id);
    } catch (err: unknown) {
      addToast(`Devam ettirilemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleCancelItem = async (id: string) => {
    try {
      await api.cancelDownload(id);
      addToast("İndirme iptal edildi", "info");
    } catch (err: unknown) {
      addToast(`İptal edilemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleRetryItem = async (id: string) => {
    try {
      await api.retryDownload(id);
    } catch (err: unknown) {
      addToast(`Yeniden deneme başarısız: ${formatError(err)}`, "danger");
    }
  };

  const handleRemoveItem = async (id: string) => {
    try {
      await api.removeQueueItem(id);
      setQueue((prev) => prev.filter((i) => i.id !== id));
    } catch (err: unknown) {
      addToast(`Kuyruktan silinemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleClearCompleted = async () => {
    try {
      await api.clearCompletedQueue();
      const updated = await api.getQueue();
      setQueue(updated);
      completedCountRef.current = updated.filter((i) => i.status === "completed").length;
    } catch (err: unknown) {
      addToast(`Kuyruk temizlenemedi: ${formatError(err)}`, "danger");
    }
  };

  const handlePauseAll = async () => {
    try {
      await api.pauseAllQueue();
      const updated = await api.getQueue();
      setQueue(updated);
      addToast("Tüm indirmeler duraklatıldı", "info");
    } catch (err: unknown) {
      addToast(`Kuyruk duraklatılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handleResumeAll = async () => {
    try {
      await api.resumeAllQueue();
      const updated = await api.getQueue();
      setQueue(updated);
      addToast("Kuyruk devam ettiriliyor", "info");
    } catch (err: unknown) {
      addToast(`Kuyruk başlatılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handleCancelAll = async () => {
    try {
      await api.cancelAllQueue();
      const updated = await api.getQueue();
      setQueue(updated);
      addToast("Tüm aktif indirmeler iptal edildi", "info");
    } catch (err: unknown) {
      addToast(`Kuyruk iptal edilemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleClearAll = async () => {
    try {
      await api.clearAllQueue();
      setQueue([]);
      completedCountRef.current = 0;
      addToast("Kuyruk tamamen temizlendi", "success");
    } catch (err: unknown) {
      addToast(`Kuyruk temizlenemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleOpenFile = async (path: string) => {
    try {
      await api.openFile(path);
    } catch (err: unknown) {
      addToast(`Dosya açılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handleOpenFolder = async (path: string) => {
    try {
      await api.openFolder(path);
    } catch (err: unknown) {
      addToast(`Klasör açılamadı: ${formatError(err)}`, "danger");
    }
  };

  const handleClearHistory = async () => {
    try {
      await api.clearHistory();
      setHistory([]);
      addToast("İndirme geçmişi temizlendi", "success");
    } catch (err: unknown) {
      addToast(`Geçmiş silinemedi: ${formatError(err)}`, "danger");
    }
  };

  const handleSaveSettings = async (updated: AppSettings) => {
    const saved = await api.saveSettings(updated);
    setSettings(saved);
  };

  return (
    <TooltipPrimitive.Provider delayDuration={350}>
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        <WindowTitlebar resolvedTheme={resolvedTheme} />

        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Sidebar Navigation */}
          <aside className="w-60 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between z-20 shrink-0">
            <div className="flex flex-col">
              {/* Navigation Links */}
              <nav className="p-3 space-y-1">
              <button
                type="button"
                onClick={() => setCurrentNav("discover")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  currentNav === "discover"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-md shadow-[var(--primary)]/25"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Compass className="w-4 h-4" />
                  <span>Keşfet & Ara</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCurrentNav("queue")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  currentNav === "queue"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-md shadow-[var(--primary)]/25"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Download className="w-4 h-4" />
                  <span>İndirme Kuyruğu</span>
                </div>
                {activeCount > 0 ? (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      currentNav === "queue"
                        ? "bg-black/15 text-[var(--primary-foreground)]"
                        : "bg-[var(--primary-soft)] text-[var(--primary)]"
                    }`}
                  >
                    {activeCount}
                  </span>
                ) : queue.length > 0 ? (
                  <span
                    className={`text-[10px] ${
                      currentNav === "queue"
                        ? "text-[var(--primary-foreground)]/80"
                        : "text-[var(--muted-foreground)]"
                    }`}
                  >
                    {queue.length}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setCurrentNav("playlists")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  currentNav === "playlists"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-md shadow-[var(--primary)]/25"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <ListVideo className="w-4 h-4" />
                  <span>Oynatma Listeleri</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCurrentNav("library")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  currentNav === "library"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-md shadow-[var(--primary)]/25"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Library className="w-4 h-4" />
                  <span>İndirilenler & Arşiv</span>
                </div>
                {history.length > 0 && (
                  <span
                    className={`text-[10px] ${
                      currentNav === "library"
                        ? "text-[var(--primary-foreground)]/80"
                        : "text-[var(--muted-foreground)]"
                    }`}
                  >
                    {history.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCurrentNav("settings")}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  currentNav === "settings"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-md shadow-[var(--primary)]/25"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <SettingsIcon className="w-4 h-4" />
                  <span>Ayarlar & Motor</span>
                </div>
              </button>
            </nav>
          </div>

          {/* Bottom Status Card */}
          <div className="p-3 border-t border-[var(--border)]">
            <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--muted-foreground)] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>Aktif İndirme</span>
                </span>
                <span className="font-semibold text-[11px] text-[var(--foreground)]">
                  {activeCount} işlem
                </span>
              </div>

              {totalSpeed > 0 && (
                <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)] pt-1 border-t border-[var(--border)]/60">
                  <span>Toplam Hız</span>
                  <span className="text-[var(--primary)] font-semibold">
                    {formatSpeed(totalSpeed)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)] pt-1">
                <span className="truncate max-w-[130px] flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-[var(--muted-foreground)]" />
                  yt-dlp: {engineStatus?.ytdlpVersion ? "v" + engineStatus.ytdlpVersion : "Hazır"}
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    engineStatus?.ytdlpReady ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
                  }`}
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[var(--background)]">
          {/* Top Window Bar */}
          <Titlebar
            pageTitle={NAV_METADATA[currentNav].title}
            pageBody={NAV_METADATA[currentNav].desc}
            theme={resolvedTheme}
            activeCount={activeCount}
            totalSpeed={totalSpeed}
            engineStatus={engineStatus}
            onNavigate={setCurrentNav}
            onToggleTheme={toggleTheme}
          />

          {/* Tab Screens */}
          <main className="flex-1 overflow-y-auto p-5 relative app-scrollbar">
            {!loading &&
              engineStatus &&
              (!engineStatus.ytdlpReady || !engineStatus.ffmpegReady) &&
              currentNav !== "settings" && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5 text-[var(--foreground)]">
                    <AlertCircle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
                    <span>
                      Eksik indirme bileşeni tespit edildi:{" "}
                      <strong>
                        {[
                          !engineStatus.ytdlpReady ? "yt-dlp" : null,
                          !engineStatus.ffmpegReady ? "FFmpeg" : null,
                        ]
                          .filter(Boolean)
                          .join(" ve ")}
                      </strong>
                      . Yüksek kalite video birleştirme ve MP3/FLAC dönüştürme için tek tıkla kurabilirsiniz.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentNav("settings")}
                    className="shrink-0 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] transition-colors"
                  >
                    Ayarlar&apos;dan Kur
                  </button>
                </div>
              )}

            {loading && !settings ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-[var(--muted-foreground)]">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
                <p className="text-xs font-medium">AtrisTube başlatılıyor...</p>
              </div>
            ) : (
              <>
                {currentNav === "discover" && (
                  <DiscoverScreen
                    settings={settings}
                    onEnqueueBatch={handleEnqueueBatch}
                    onToast={addToast}
                  />
                )}

                {currentNav === "queue" && (
                  <QueueScreen
                    queue={queue}
                    onStartQueue={handleStartQueue}
                    onPauseAll={handlePauseAll}
                    onResumeAll={handleResumeAll}
                    onCancelAll={handleCancelAll}
                    onClearAll={handleClearAll}
                    onPauseItem={handlePauseItem}
                    onResumeItem={handleResumeItem}
                    onCancelItem={handleCancelItem}
                    onRetryItem={handleRetryItem}
                    onRemoveItem={handleRemoveItem}
                    onClearCompleted={handleClearCompleted}
                    onOpenFile={handleOpenFile}
                    onOpenFolder={handleOpenFolder}
                  />
                )}

                {currentNav === "playlists" && (
                  <PlaylistsScreen
                    settings={settings}
                    onEnqueueBatch={handleEnqueueBatch}
                    onToast={addToast}
                  />
                )}

                {currentNav === "library" && (
                  <LibraryScreen
                    history={history}
                    onClearHistory={handleClearHistory}
                    onOpenFile={handleOpenFile}
                    onOpenFolder={handleOpenFolder}
                  />
                )}

                {currentNav === "settings" && settings && (
                  <SettingsScreen
                    settings={settings}
                    engineStatus={engineStatus}
                    onSaveSettings={handleSaveSettings}
                    onRefreshEngineStatus={loadBootstrap}
                    onToast={addToast}
                  />
                )}
              </>
            )}
          </main>
        </div>
        </div>

        {/* Toast Notification Container */}
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.tone === "danger" ? "alert" : "status"}
              className={`pointer-events-auto toast-enter flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md transition-all bg-[var(--surface-raised)] ${
                toast.tone === "success"
                  ? "border-[var(--success-border)] text-[var(--success)]"
                  : toast.tone === "info"
                  ? "border-[var(--info-border)] text-[var(--info)]"
                  : "border-[var(--danger-border)] text-[var(--danger)]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {toast.tone === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : toast.tone === "info" ? (
                  <Info className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="text-xs font-medium text-[var(--foreground)]">
                  {toast.msg}
                </span>
              </div>
              <button
                type="button"
                aria-label="Bildirimi kapat"
                onClick={() => removeToast(toast.id)}
                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </TooltipPrimitive.Provider>
  );
}
