import { useState, useMemo } from "react";
import { FolderOpen, Music, Play, Search, Trash2, Video, X } from "lucide-react";
import { Badge, Button, Card, Dialog, EmptyState, Tooltip } from "@/components/ui";
import { formatBytes, formatDate } from "@/lib/utils";
import type { HistoryItem } from "@/types";

type Props = {
  history: HistoryItem[];
  onClearHistory: () => Promise<void>;
  onOpenFile: (path: string) => void | Promise<void>;
  onOpenFolder: (path: string) => void | Promise<void>;
  onToast?: (msg: string, tone?: "success" | "danger") => void;
};

export function LibraryScreen({
  history,
  onClearHistory,
  onOpenFile,
  onOpenFolder,
  onToast,
}: Props) {
  const [filterType, setFilterType] = useState<"all" | "video" | "audio">("all");
  const [search, setSearch] = useState("");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const reportError = (msg: string) => {
    if (onToast) {
      onToast(msg, "danger");
    } else {
      setActionError(msg);
    }
  };

  const handleOpenFile = async (path: string) => {
    setActionError(null);
    try {
      await onOpenFile(path);
    } catch (err: unknown) {
      reportError(`Dosya açılamadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleOpenFolder = async (path: string) => {
    setActionError(null);
    try {
      await onOpenFolder(path);
    } catch (err: unknown) {
      reportError(`Klasör açılamadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleConfirmClear = async () => {
    if (clearing) return;
    setClearing(true);
    setActionError(null);
    try {
      await onClearHistory();
      setConfirmClearOpen(false);
    } catch (err: unknown) {
      reportError(`Geçmiş temizlenemedi: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setClearing(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return history.filter((item) => {
      const matchesSearch =
        !normalizedSearch ||
        (item.title ?? "").toLowerCase().includes(normalizedSearch) ||
        (item.channelTitle ?? "").toLowerCase().includes(normalizedSearch);

      const matchesType =
        filterType === "all" || item.formatType === filterType;

      return matchesSearch && matchesType;
    });
  }, [history, search, filterType]);

  const totalSize = useMemo(() => {
    return history.reduce((acc, curr) => acc + curr.sizeBytes, 0);
  }, [history]);

  return (
    <div className="space-y-4 page-enter">
      {/* Top Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)] pointer-events-none" />
            <input
              type="text"
              aria-label="Kitaplıkta ara"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kitaplıkta arayın..."
              className="h-8 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--input)] pl-8 pr-3 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs">
            <button
              type="button"
              aria-pressed={filterType === "all"}
              onClick={() => setFilterType("all")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filterType === "all" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Tümü ({history.length})
            </button>
            <button
              type="button"
              aria-pressed={filterType === "video"}
              onClick={() => setFilterType("video")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filterType === "video" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Videolar
            </button>
            <button
              type="button"
              aria-pressed={filterType === "audio"}
              onClick={() => setFilterType("audio")}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                filterType === "audio" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              Müzikler
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-[var(--muted-foreground)] font-mono">
          <span>Toplam: {formatBytes(totalSize)}</span>
          {history.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={clearing}
              onClick={() => setConfirmClearOpen(true)}
              className="h-8 text-xs text-[var(--muted-foreground)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              <span>Geçmişi Temizle</span>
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

      {/* History Items Grid */}
      {filteredHistory.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredHistory.map((item) => (
            <Card
              key={item.id}
              className="p-3 border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-hover)] transition-all flex items-center gap-3"
            >
              <div className="relative w-20 h-14 rounded-lg overflow-hidden bg-[var(--surface-raised)] shrink-0">
                <img
                  src={item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-1 left-1">
                  {item.formatType === "audio" ? (
                    <div className="p-0.5 rounded bg-black/70 text-emerald-400">
                      <Music className="h-2.5 w-2.5" />
                    </div>
                  ) : (
                    <div className="p-0.5 rounded bg-black/70 text-sky-400">
                      <Video className="h-2.5 w-2.5" />
                    </div>
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-[var(--foreground)] truncate" title={item.title}>
                  {item.title}
                </h4>
                <p className="text-[10px] text-[var(--muted-foreground)] truncate mt-0.5">
                  {item.channelTitle} • {item.duration}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--muted-foreground)] font-mono">
                  <Badge tone="neutral" className="h-4 px-1.5 text-[9px] uppercase">
                    {item.formatExt}
                  </Badge>
                  <span>{formatBytes(item.sizeBytes)}</span>
                  <span>•</span>
                  <span>{formatDate(item.completedAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Tooltip content="Oynat">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`${item.title} dosyasını oynat`}
                    onClick={() => handleOpenFile(item.destinationPath)}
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
                    onClick={() => handleOpenFolder(item.destinationPath)}
                    className="h-8 w-8 text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                  >
                    <FolderOpen className="h-4 w-4" />
                  </Button>
                </Tooltip>
              </div>
            </Card>
          ))}
        </div>
      ) : history.length > 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6 text-[var(--muted-foreground)]" />}
          title="Eşleşen Öğe Bulunamadı"
          body="Arama teriminize veya seçili kategoriye uyan indirilmiş medya yok."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSearch("");
                setFilterType("all");
              }}
            >
              Filtreyi Temizle
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6 text-[var(--muted-foreground)]" />}
          title="Medya Geçmişi Boş"
          body="Tamamlanan video ve ses indirmeleri burada listelenir ve tek tıkla açılabilir."
        />
      )}

      {/* Clear History Confirmation Dialog */}
      <Dialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="İndirme Geçmişini Temizle"
        description="Kitaplıktaki tüm geçmiş kayıtları silinecektir. Diskteki indirilmiş dosyalarınız etkilenmez."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="ghost" disabled={clearing} onClick={() => setConfirmClearOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="danger" disabled={clearing} onClick={handleConfirmClear}>
              Evet, Geçmişi Temizle
            </Button>
          </div>
        }
      >
        <div className="py-2 text-xs text-[var(--muted-foreground)]">
          Toplam <span className="font-semibold text-[var(--foreground)]">{history.length}</span> kayıt kitaplıktan kaldırılacaktır.
        </div>
      </Dialog>
    </div>
  );
}
