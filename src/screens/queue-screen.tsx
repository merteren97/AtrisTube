import { useState } from "react";
import {
  Ban,
  Download,
  FolderOpen,
  Music,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Badge, Button, Card, Dialog, EmptyState, Progress, Tooltip } from "@/components/ui";
import { formatBytes, formatEta, formatSpeed, percentage, statusTone, statusLabel } from "@/lib/utils";
import type { QueueItem } from "@/types";

type Props = {
  queue: QueueItem[];
  onStartQueue: () => Promise<void>;
  onPauseAll: () => Promise<void>;
  onResumeAll: () => Promise<void>;
  onCancelAll: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onPauseItem: (id: string) => Promise<void>;
  onResumeItem: (id: string) => Promise<void>;
  onCancelItem: (id: string) => Promise<void>;
  onRetryItem: (id: string) => Promise<void>;
  onRemoveItem: (id: string) => Promise<void>;
  onClearCompleted: () => Promise<void>;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
};

function defaultPhaseLabel(status: QueueItem["status"]): string {
  switch (status) {
    case "completed":
      return "Tamamlandı";
    case "failed":
      return "İndirme başarısız";
    case "cancelled":
      return "İptal edildi";
    case "paused":
      return "Duraklatıldı";
    case "preparing":
      return "Hazırlanıyor...";
    case "downloading":
      return "İndiriliyor...";
    case "processing":
      return "İşleniyor...";
    default:
      return "Sırada bekliyor...";
  }
}

export function QueueScreen({
  queue,
  onStartQueue,
  onPauseAll,
  onResumeAll,
  onCancelAll,
  onClearAll,
  onPauseItem,
  onResumeItem,
  onCancelItem,
  onRetryItem,
  onRemoveItem,
  onClearCompleted,
  onOpenFile,
  onOpenFolder,
}: Props) {
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [busyItemIds, setBusyItemIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);

  const queuedItems = queue.filter((i) => i.status === "queued");
  const activeItems = queue.filter((i) =>
    ["downloading", "preparing", "processing", "queued"].includes(i.status)
  );
  const pausedOrFailedItems = queue.filter((i) =>
    ["paused", "cancelled", "failed"].includes(i.status)
  );
  const completedItems = queue.filter((i) => i.status === "completed");

  const filteredQueue = queue.filter((item) => {
    if (filter === "active") return ["downloading", "preparing", "processing", "queued"].includes(item.status);
    if (filter === "completed") return item.status === "completed";
    return true;
  });

  const runGlobalAction = async (fn: () => Promise<void>, onSuccess?: () => void) => {
    if (globalBusy) return;
    setGlobalBusy(true);
    setActionError(null);
    try {
      await fn();
      onSuccess?.();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setGlobalBusy(false);
    }
  };

  const runItemAction = async (id: string, fn: () => Promise<void>) => {
    if (busyItemIds.has(id)) return;
    setBusyItemIds((prev) => new Set(prev).add(id));
    setActionError(null);
    try {
      await fn();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyItemIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-4 page-enter">
      {/* Top Summary & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 p-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs">
            <button
              type="button"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filter === "all" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Tümü ({queue.length})
            </button>
            <button
              type="button"
              aria-pressed={filter === "active"}
              onClick={() => setFilter("active")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filter === "active" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Aktif ({activeItems.length})
            </button>
            <button
              type="button"
              aria-pressed={filter === "completed"}
              onClick={() => setFilter("completed")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filter === "completed" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Bitenler ({completedItems.length})
            </button>
          </div>
        </div>

        {/* Global Queue Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Start Queue (queued items waiting) */}
          {queuedItems.length > 0 && pausedOrFailedItems.length === 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onStartQueue)}
              className="gap-1.5 h-8 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400/20" />
              <span>Kuyruğu Başlat</span>
            </Button>
          )}

          {/* Resume All */}
          {pausedOrFailedItems.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onResumeAll)}
              className="gap-1.5 h-8 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400/20" />
              <span>{activeItems.length === 0 ? "Tümünü Devam Ettir" : "Tümünü Başlat"}</span>
            </Button>
          )}

          {/* Pause All */}
          {activeItems.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onPauseAll)}
              className="gap-1.5 h-8 text-xs text-amber-400 hover:bg-amber-400/10 hover:text-amber-300"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Tümünü Duraklat</span>
            </Button>
          )}

          {/* Cancel All */}
          {activeItems.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={globalBusy}
              onClick={() => setConfirmCancelOpen(true)}
              className="gap-1.5 h-8 text-xs text-rose-400 hover:bg-rose-400/10 hover:text-rose-300"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Kuyruğu İptal Et</span>
            </Button>
          )}

          {/* Clear Completed */}
          {completedItems.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onClearCompleted)}
              className="gap-1.5 h-8 text-xs text-[var(--muted-foreground)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Tamamlananları Temizle</span>
            </Button>
          )}

          {/* Clear Entire Queue */}
          {queue.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={globalBusy}
              onClick={() => setConfirmClearOpen(true)}
              className="gap-1.5 h-8 text-xs text-rose-400/70 hover:text-rose-400 hover:bg-rose-400/10"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              <span>Kuyruğu Temizle</span>
            </Button>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300"
        >
          <span className="truncate">{actionError}</span>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Hata mesajını kapat"
            onClick={() => setActionError(null)}
            className="h-6 w-6 text-rose-300 hover:text-white shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Queue Items List */}
      {filteredQueue.length > 0 ? (
        <div className="space-y-2.5">
          {filteredQueue.map((item) => {
            const isDownloading = item.status === "downloading" || item.status === "processing";
            const canPause = ["downloading", "preparing", "processing"].includes(item.status);
            const canCancel = ["queued", "preparing", "downloading", "processing", "paused"].includes(item.status);
            const isCompleted = item.status === "completed";
            const canRetry = item.status === "failed" || item.status === "cancelled";
            const isPaused = item.status === "paused";
            const isItemBusy = busyItemIds.has(item.id) || globalBusy;
            const percent = percentage(item.downloadedBytes, item.totalBytes);

            return (
              <Card
                key={item.id}
                className="p-3.5 border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-hover)] transition-all"
              >
                <div className="flex items-start gap-3.5">
                  {/* Thumbnail */}
                  <div className="relative w-24 h-[60px] rounded-lg overflow-hidden bg-[var(--surface-raised)] shrink-0">
                    <img
                      src={item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-1 left-1">
                      {item.formatType === "audio" ? (
                        <div className="p-1 rounded bg-black/70 text-emerald-400">
                          <Music className="h-3 w-3" />
                        </div>
                      ) : (
                        <div className="p-1 rounded bg-black/70 text-sky-400">
                          <Video className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Main Details */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-[var(--foreground)] truncate" title={item.title}>
                          {item.title}
                        </h4>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                          <span>{item.author}</span>
                          <span>•</span>
                          <span className="font-mono">{item.duration}</span>
                          <span>•</span>
                          <span className="font-semibold uppercase text-[var(--foreground)]/80">
                            {item.targetFormat.toUpperCase()} ({item.targetQuality}
                            {item.formatType === "video" ? "p" : "k"})
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <Badge tone={statusTone(item.status)} className="shrink-0 text-[10px]">
                        {statusLabel(item.status)}
                      </Badge>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1 pt-1">
                      <Progress
                        value={percent}
                        indeterminate={item.status === "preparing" || item.status === "processing"}
                      />

                      <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)] font-mono tabular-nums">
                        <div className="flex items-center gap-1.5 truncate max-w-[320px]">
                          <span className={item.status === "failed" ? "text-rose-400 font-semibold" : ""}>
                            {item.currentPhase || defaultPhaseLabel(item.status)}
                          </span>
                          {item.status === "failed" && item.error && (
                            <Tooltip content={item.error}>
                              <span className="text-[9px] text-rose-400/80 underline truncate cursor-help">
                                (Hata detayı)
                              </span>
                            </Tooltip>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          {isDownloading && (
                            <>
                              <span className="text-[var(--primary)] font-semibold">{formatSpeed(item.speedBps)}</span>
                              <span>Kalan: {formatEta(item.etaSeconds)}</span>
                            </>
                          )}
                          <span>
                            {formatBytes(item.downloadedBytes)}
                            {item.totalBytes ? ` / ${formatBytes(item.totalBytes)}` : ""}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex items-center gap-1 shrink-0 self-center pl-2">
                    {canPause && (
                      <Tooltip content="Duraklat">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isItemBusy}
                          aria-label={`${item.title} indirmesini duraklat`}
                          onClick={() => runItemAction(item.id, () => onPauseItem(item.id))}
                          className="h-8 w-8 text-[var(--muted-foreground)] hover:text-amber-400"
                        >
                          <Pause className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}

                    {isPaused && (
                      <Tooltip content="Devam Et">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isItemBusy}
                          aria-label={`${item.title} indirmesine devam et`}
                          onClick={() => runItemAction(item.id, () => onResumeItem(item.id))}
                          className="h-8 w-8 text-[var(--muted-foreground)] hover:text-emerald-400"
                        >
                          <Play className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}

                    {canCancel && (
                      <Tooltip content="İptal Et">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isItemBusy}
                          aria-label={`${item.title} indirmesini iptal et`}
                          onClick={() => runItemAction(item.id, () => onCancelItem(item.id))}
                          className="h-8 w-8 text-[var(--muted-foreground)] hover:text-rose-400"
                        >
                          <Ban className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}

                    {canRetry && (
                      <Tooltip content="Tekrar Dene">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isItemBusy}
                          aria-label={`${item.title} indirmesini tekrar dene`}
                          onClick={() => runItemAction(item.id, () => onRetryItem(item.id))}
                          className="h-8 w-8 text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}

                    {isCompleted && item.destinationPath && (
                      <>
                        <Tooltip content="Dosyayı Oynat">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`${item.title} dosyasını oynat`}
                            onClick={() => onOpenFile(item.destinationPath!)}
                            className="h-8 w-8 text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                          >
                            <Play className="h-4 w-4" />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Klasörde Göster">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`${item.title} dosyasını klasörde göster`}
                            onClick={() => onOpenFolder(item.destinationPath!)}
                            className="h-8 w-8 text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                          >
                            <FolderOpen className="h-4 w-4" />
                          </Button>
                        </Tooltip>
                      </>
                    )}

                    <Tooltip content="Kuyruktan Sil">
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={isItemBusy}
                        aria-label={`${item.title} öğesini kuyruktan sil`}
                        onClick={() => runItemAction(item.id, () => onRemoveItem(item.id))}
                        className="h-8 w-8 text-[var(--muted-foreground)] hover:text-[var(--danger)]"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : queue.length > 0 ? (
        <EmptyState
          icon={<Download className="h-6 w-6 text-[var(--muted-foreground)]" />}
          title="Bu Filtreye Uyan Öğe Yok"
          body={
            filter === "active"
              ? "Şu anda aktif veya sırada bekleyen bir indirme bulunmuyor."
              : "Henüz tamamlanmış bir indirme bulunmuyor."
          }
          action={
            <Button size="sm" variant="secondary" onClick={() => setFilter("all")}>
              Tüm Kuyruğu Göster
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<Download className="h-6 w-6 text-[var(--muted-foreground)]" />}
          title="Kuyruk Boş"
          body="Keşfet ekranından video veya oynatma listesi seçerek indirme kuyruğuna ekleyebilirsiniz."
        />
      )}

      {/* Clear All Confirmation Dialog */}
      <Dialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Kuyruğu Tamamen Temizle"
        description="Kuyruktaki tüm indirmeler sonlandırılacak ve listedeki tüm öğeler silinecektir. Devam etmek istiyor musunuz?"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="ghost" disabled={globalBusy} onClick={() => setConfirmClearOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onClearAll, () => setConfirmClearOpen(false))}
            >
              Evet, Tümünü Temizle
            </Button>
          </div>
        }
      >
        <div className="py-2 text-xs text-[var(--muted-foreground)]">
          Toplam <span className="font-semibold text-[var(--foreground)]">{queue.length}</span> öğe listeden kaldırılacaktır.
        </div>
      </Dialog>

      {/* Cancel All Confirmation Dialog */}
      <Dialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="Tüm İndirmeleri İptal Et"
        description="Devam eden ve sıradaki tüm indirmeler durdurulup iptal edilecektir. Emin misiniz?"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="ghost" disabled={globalBusy} onClick={() => setConfirmCancelOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              disabled={globalBusy}
              onClick={() => runGlobalAction(onCancelAll, () => setConfirmCancelOpen(false))}
            >
              İptal Et
            </Button>
          </div>
        }
      >
        <div className="py-2 text-xs text-[var(--muted-foreground)]">
          Aktif ve sıradaki <span className="font-semibold text-[var(--foreground)]">{activeItems.length}</span> indirme iptal edilecektir.
        </div>
      </Dialog>
    </div>
  );
}
