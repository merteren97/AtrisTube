import { useState, useEffect, useRef } from "react";
import { Check, CheckSquare, Download, ListVideo, Music, Settings2, Square, Video } from "lucide-react";
import { Button, Dialog } from "@/components/ui";
import type { AppSettings, EnqueuePayload, PlaylistInfo } from "@/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playlist: PlaylistInfo | null;
  onEnqueueBatch: (items: EnqueuePayload[]) => void;
  settings?: AppSettings | null;
};

const AUDIO_FORMATS: { id: "mp3" | "m4a" | "flac" | "opus"; label: string }[] = [
  { id: "mp3", label: "MP3" },
  { id: "m4a", label: "M4A" },
  { id: "flac", label: "FLAC" },
  { id: "opus", label: "OPUS" },
];

const AUDIO_QUALITIES: { id: string; label: string }[] = [
  { id: "320", label: "320 kbps" },
  { id: "256", label: "256 kbps" },
  { id: "192", label: "192 kbps" },
  { id: "128", label: "128 kbps" },
];

const VIDEO_QUALITIES: { id: string; label: string }[] = [
  { id: "best", label: "En İyi" },
  { id: "2160", label: "4K (2160p)" },
  { id: "1440", label: "2K (1440p)" },
  { id: "1080", label: "1080p FHD" },
  { id: "720", label: "720p HD" },
  { id: "480", label: "480p SD" },
];

export function PlaylistDrawer({
  open,
  onOpenChange,
  playlist,
  onEnqueueBatch,
  settings,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [formatType, setFormatType] = useState<"video" | "audio">("audio");
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "flac" | "opus">(
    settings?.defaultAudioFormat || "mp3"
  );
  const [audioQuality, setAudioQuality] = useState<string>(
    settings?.defaultAudioQuality || "320"
  );
  const [videoQuality, setVideoQuality] = useState<string>(
    settings?.defaultVideoQuality || "1080"
  );
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (playlist?.items) {
      setSelectedIds(new Set(playlist.items.map((i) => i.id)));
    }
  }, [playlist]);

  // Sync defaults only when drawer transitions from closed -> open,
  // so user edits aren't overwritten if settings reference updates while open.
  useEffect(() => {
    if (open && !prevOpenRef.current && settings) {
      if (settings.defaultAudioFormat) {
        setAudioFormat(settings.defaultAudioFormat);
      }
      if (settings.defaultAudioQuality) {
        setAudioQuality(settings.defaultAudioQuality);
      }
      if (settings.defaultVideoQuality) {
        setVideoQuality(settings.defaultVideoQuality);
      }
    }
    prevOpenRef.current = open;
  }, [open, settings]);

  if (!playlist) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(playlist.items.map((i) => i.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const currentTargetFormat = formatType === "video" ? "mp4" : audioFormat;
  const currentTargetQuality = formatType === "video" ? videoQuality : audioQuality;
  const qualityBadgeText =
    formatType === "video"
      ? currentTargetQuality === "best"
        ? "En İyi"
        : `${currentTargetQuality}p`
      : `${currentTargetQuality}k`;

  const handleEnqueue = () => {
    const selectedItems = playlist.items.filter((item) => selectedIds.has(item.id));
    const payloads: EnqueuePayload[] = selectedItems.map((item) => ({
      videoId: item.id,
      title: item.title,
      url: item.url,
      thumbnail: item.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
      author: item.channelTitle || playlist.author,
      duration: item.duration,
      formatType,
      targetFormat: currentTargetFormat,
      targetQuality: currentTargetQuality,
    }));

    onEnqueueBatch(payloads);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Oynatma Listesi İndirme Stüdyosu"
      description={`${playlist.title} (${playlist.videoCount} video)`}
      maxWidth="min(760px, calc(100vw - 32px))"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--foreground)]">{selectedIds.size}</span> / {playlist.items.length} video seçildi
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Kapat
            </Button>
            <Button
              variant="primary"
              disabled={selectedIds.size === 0}
              onClick={handleEnqueue}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              <span>
                {selectedIds.size > 0
                  ? `${selectedIds.size} Parçayı ${currentTargetFormat.toUpperCase()} (${qualityBadgeText}) Olarak İndir`
                  : "İndirilecek Parça Seçin"}
              </span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Playlist Header & Batch Settings Card */}
        <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] space-y-3">
          <div className="flex gap-4 items-start">
            {playlist.thumbnail ? (
              <img
                src={playlist.thumbnail}
                alt={playlist.title}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  const fallbackId = playlist.items[0]?.id;
                  if (fallbackId) {
                    e.currentTarget.src = `https://i.ytimg.com/vi/${fallbackId}/hqdefault.jpg`;
                  }
                }}
                className="w-24 h-16 rounded-lg object-cover bg-[var(--surface-raised)] shrink-0"
              />
            ) : (
              <div className="w-24 h-16 rounded-lg bg-[var(--surface-raised)] grid place-items-center text-[var(--muted-foreground)] shrink-0">
                <ListVideo className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-[var(--foreground)] line-clamp-1">{playlist.title}</h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                {playlist.author} • {playlist.videoCount} video
              </p>

              <div className="flex items-center gap-1.5 mt-2">
                <Button size="sm" variant="ghost" onClick={selectAll} className="h-6 text-[11px] px-2">
                  <CheckSquare className="h-3 w-3 mr-1" /> Tümünü Seç
                </Button>
                <Button size="sm" variant="ghost" onClick={deselectAll} className="h-6 text-[11px] px-2">
                  <Square className="h-3 w-3 mr-1" /> Temizle
                </Button>
              </div>
            </div>
          </div>

          {/* Format and Quality Controls */}
          <div className="pt-2.5 border-t border-[var(--border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--foreground)]">İndirme Formatı ve Kalitesi:</span>
              {settings && (
                <span className="text-[11px] text-[var(--muted-foreground)] flex items-center gap-1">
                  <Settings2 className="h-3 w-3 text-[var(--primary)]" />
                  Varsayılan Ayarlar Yüklendi
                </span>
              )}
            </div>

            {/* Type selector: Audio vs Video */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[var(--surface-raised)] p-0.5 rounded-lg border border-[var(--border)]">
                <button
                  type="button"
                  aria-pressed={formatType === "audio"}
                  onClick={() => setFormatType("audio")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    formatType === "audio"
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <Music className="h-3.5 w-3.5" />
                  <span>Müzik / Ses</span>
                </button>
                <button
                  type="button"
                  aria-pressed={formatType === "video"}
                  onClick={() => setFormatType("video")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    formatType === "video"
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video (MP4)</span>
                </button>
              </div>

              {/* Audio Controls */}
              {formatType === "audio" && (
                <div className="flex flex-wrap items-center gap-2">
                  {/* Format Pills */}
                  <div className="flex items-center bg-[var(--surface-raised)] p-0.5 rounded-lg border border-[var(--border)]">
                    {AUDIO_FORMATS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        aria-pressed={audioFormat === fmt.id}
                        onClick={() => setAudioFormat(fmt.id)}
                        className={`px-2 py-1 text-xs font-medium rounded transition-all ${
                          audioFormat === fmt.id
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold"
                            : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>

                  {/* Quality Pills */}
                  <div className="flex items-center bg-[var(--surface-raised)] p-0.5 rounded-lg border border-[var(--border)]">
                    {AUDIO_QUALITIES.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        aria-pressed={audioQuality === q.id}
                        onClick={() => setAudioQuality(q.id)}
                        className={`px-2 py-1 text-xs font-medium rounded transition-all ${
                          audioQuality === q.id
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold"
                            : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Video Controls */}
              {formatType === "video" && (
                <div className="flex flex-wrap items-center gap-1 bg-[var(--surface-raised)] p-0.5 rounded-lg border border-[var(--border)]">
                  {VIDEO_QUALITIES.map((vq) => (
                    <button
                      key={vq.id}
                      type="button"
                      aria-pressed={videoQuality === vq.id}
                      onClick={() => setVideoQuality(vq.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-all ${
                        videoQuality === vq.id
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {vq.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Video List */}
        <div className="border border-[var(--border)] rounded-xl overflow-hidden divide-y divide-[var(--border)] max-h-[380px] overflow-y-auto app-scrollbar">
          {playlist.items.map((item, index) => {
            const isSelected = selectedIds.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                onClick={() => toggleSelect(item.id)}
                className={`w-full flex items-center gap-3 p-2.5 text-left hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus)] ${
                  isSelected ? "bg-[var(--surface-subtle)]" : "opacity-60"
                }`}
              >
                <div
                  className={`selection-box shrink-0 ${
                    isSelected ? "selection-box-active" : ""
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 text-[var(--primary-foreground)]" strokeWidth={3} />}
                </div>

                <span className="font-mono text-[11px] text-[var(--muted-foreground)] w-6 text-right shrink-0">
                  {index + 1}
                </span>

                <img
                  src={item.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`}
                  alt={item.title}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
                  }}
                  className="w-14 h-9 rounded object-cover bg-[var(--surface-raised)] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[var(--foreground)] truncate">{item.title}</p>
                  <p className="text-[10px] text-[var(--muted-foreground)] truncate">{item.channelTitle}</p>
                </div>

                <span className="font-mono text-[11px] text-[var(--muted-foreground)] shrink-0 px-2">
                  {item.duration}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
