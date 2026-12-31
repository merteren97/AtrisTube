import { useState, useEffect, useRef } from "react";
import { CheckSquare, Flame, Loader2, Music, Search, Sparkles, Square, Video, X } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { MediaCard } from "@/components/media-card";
import { FormatModal } from "@/components/format-modal";
import { PlaylistDrawer } from "@/components/playlist-drawer";
import { api } from "@/lib/native";
import type { AppSettings, EnqueuePayload, MediaInspectionResult, PlaylistInfo, VideoSearchResult } from "@/types";

type Props = {
  settings?: AppSettings | null;
  onEnqueueBatch: (items: EnqueuePayload[]) => Promise<void>;
  onToast: (msg: string, tone?: "success" | "danger") => void;
};

function parseYouTubeUrl(text: string): URL | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    const isYtHost =
      host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
    if (!isYtHost) return null;
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function isYouTubeUrl(text: string): boolean {
  return parseYouTubeUrl(text) !== null;
}

function isPlaylistUrl(text: string): boolean {
  const url = parseYouTubeUrl(text);
  if (!url) return false;
  const path = url.pathname.replace(/\/+$/, "");
  return path === "/playlist" && url.searchParams.has("list");
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}

export function DiscoverScreen({ settings, onEnqueueBatch, onToast }: Props) {
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<VideoSearchResult[]>([]);
  const [continuationToken, setContinuationToken] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);

  // Multi-selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Inspect & format modal state
  const [inspectVideo, setInspectVideo] = useState<VideoSearchResult | null>(null);
  const [inspection, setInspection] = useState<MediaInspectionResult | null>(null);
  const [loadingInspection, setLoadingInspection] = useState(false);
  const [formatModalOpen, setFormatModalOpen] = useState(false);

  // Playlist drawer state
  const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(false);
  const [playlistInfo, setPlaylistInfo] = useState<PlaylistInfo | null>(null);
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const suggestDebounceRef = useRef<number | null>(null);
  const suggestSeqRef = useRef(0);
  const searchSeqRef = useRef(0);
  const activeQueryRef = useRef("");

  const audioFormat = settings?.defaultAudioFormat || "mp3";
  const audioQuality = settings?.defaultAudioQuality || "320";
  const videoQuality = settings?.defaultVideoQuality || "1080";
  const bulkAudioLabel =
    audioFormat === "flac"
      ? "Toplu FLAC İndir"
      : `Toplu ${audioFormat.toUpperCase()} İndir (${audioQuality}k)`;
  const bulkVideoLabel =
    videoQuality === "best"
      ? "Toplu MP4 İndir (En İyi)"
      : `Toplu MP4 İndir (${videoQuality}p)`;

  // Cleanup pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (suggestDebounceRef.current) {
        window.clearTimeout(suggestDebounceRef.current);
      }
      suggestSeqRef.current += 1;
      searchSeqRef.current += 1;
    };
  }, []);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Initial popular search
  useEffect(() => {
    handleSearch("En popüler müzikler 2026");
  }, []);

  // Handle autocomplete input
  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (suggestDebounceRef.current) {
      window.clearTimeout(suggestDebounceRef.current);
      suggestDebounceRef.current = null;
    }

    const seq = ++suggestSeqRef.current;

    if (!val.trim() || isYouTubeUrl(val)) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    suggestDebounceRef.current = window.setTimeout(async () => {
      try {
        const list = await api.getSuggestions(val);
        if (seq !== suggestSeqRef.current) return;
        setSuggestions(list);
        setShowSuggestions(list.length > 0);
      } catch {
        if (seq !== suggestSeqRef.current) return;
        setSuggestions([]);
        setShowSuggestions(false);
      }
    }, 160);
  };

  const handleSearch = async (searchQuery: string) => {
    if (suggestDebounceRef.current) {
      window.clearTimeout(suggestDebounceRef.current);
      suggestDebounceRef.current = null;
    }
    suggestSeqRef.current += 1;
    setShowSuggestions(false);

    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const seq = ++searchSeqRef.current;

    // Check if it's a pure playlist URL
    if (isPlaylistUrl(trimmed)) {
      setLoadingPlaylist(true);
      try {
        const info = await api.inspectPlaylist(trimmed);
        if (seq !== searchSeqRef.current) return;
        setPlaylistInfo(info);
        setPlaylistDrawerOpen(true);
      } catch (err: unknown) {
        if (seq !== searchSeqRef.current) return;
        onToast(getErrorMessage(err), "danger");
      } finally {
        if (seq === searchSeqRef.current) setLoadingPlaylist(false);
      }
      return;
    }

    // Check if it's a single video URL (including watch?v=...&list=RD...)
    if (isYouTubeUrl(trimmed)) {
      setLoadingInspection(true);
      try {
        const insp = await api.inspectUrl(trimmed);
        if (seq !== searchSeqRef.current) return;
        setInspection(insp);
        setInspectVideo({
          id: insp.id,
          title: insp.title,
          url: trimmed,
          duration: insp.duration,
          durationSeconds: insp.durationSeconds,
          channelTitle: insp.author,
          thumbnails: [{ url: insp.thumbnail }],
        });
        setFormatModalOpen(true);
      } catch (err: unknown) {
        if (seq !== searchSeqRef.current) return;
        onToast(getErrorMessage(err), "danger");
      } finally {
        if (seq === searchSeqRef.current) setLoadingInspection(false);
      }
      return;
    }

    // Regular keyword search via InnerTube
    activeQueryRef.current = trimmed;
    setActiveQuery(trimmed);
    setLoading(true);
    setSelectedIds(new Set());
    try {
      const res = await api.searchYouTube(trimmed);
      if (seq !== searchSeqRef.current) return;
      setResults(res.items);
      setContinuationToken(res.continuationToken);
    } catch (err: unknown) {
      if (seq !== searchSeqRef.current) return;
      onToast(getErrorMessage(err), "danger");
    } finally {
      if (seq === searchSeqRef.current) setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    const targetQuery = activeQueryRef.current || activeQuery;
    if (!continuationToken || !targetQuery || loading || loadingMore) return;

    const seq = searchSeqRef.current;
    setLoadingMore(true);
    try {
      const res = await api.searchYouTube(targetQuery, continuationToken);
      if (seq !== searchSeqRef.current) return;
      setResults((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNew = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNew];
      });
      setContinuationToken(res.continuationToken);
    } catch {
      if (seq !== searchSeqRef.current) return;
      onToast("Daha fazla video yüklenemedi", "danger");
    } finally {
      if (seq === searchSeqRef.current) setLoadingMore(false);
    }
  };

  // Toggle card select
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(results.map((r) => r.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  // Quick download
  const handleQuickDownload = async (video: VideoSearchResult, formatType: "video" | "audio") => {
    const targetVideoQuality =
      settings?.defaultVideoQuality === "best"
        ? "2160"
        : settings?.defaultVideoQuality || "1080";
    const targetAudioFormat = settings?.defaultAudioFormat || "mp3";
    const targetAudioQuality = settings?.defaultAudioQuality || "320";

    const payload: EnqueuePayload = {
      videoId: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
      author: video.channelTitle,
      duration: video.duration,
      formatType,
      targetFormat: formatType === "video" ? "mp4" : targetAudioFormat,
      targetQuality: formatType === "video" ? targetVideoQuality : targetAudioQuality,
    };

    try {
      await onEnqueueBatch([payload]);
      onToast(`"${video.title.slice(0, 30)}..." kuyruğa eklendi!`, "success");
    } catch (err: unknown) {
      onToast(`Kuyruğa eklenemedi: ${getErrorMessage(err)}`, "danger");
    }
  };

  // Bulk download
  const handleBulkDownload = async (formatType: "video" | "audio") => {
    const selectedVideos = results.filter((v) => selectedIds.has(v.id));
    if (selectedVideos.length === 0) return;

    const targetVideoQuality =
      settings?.defaultVideoQuality === "best"
        ? "2160"
        : settings?.defaultVideoQuality || "1080";
    const targetAudioFormat = settings?.defaultAudioFormat || "mp3";
    const targetAudioQuality = settings?.defaultAudioQuality || "320";

    const payloads: EnqueuePayload[] = selectedVideos.map((video) => ({
      videoId: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
      author: video.channelTitle,
      duration: video.duration,
      formatType,
      targetFormat: formatType === "video" ? "mp4" : targetAudioFormat,
      targetQuality: formatType === "video" ? targetVideoQuality : targetAudioQuality,
    }));

    try {
      await onEnqueueBatch(payloads);
      onToast(`${payloads.length} video indirme kuyruğuna alındı!`, "success");
      deselectAll();
    } catch (err: unknown) {
      onToast(`Toplu indirme başlatılamadı: ${getErrorMessage(err)}`, "danger");
    }
  };

  const handleOpenInspect = (video: VideoSearchResult) => {
    setInspectVideo(video);
    setInspection(null);
    setFormatModalOpen(true);
  };

  const isBusy = loading || loadingPlaylist || loadingInspection;

  return (
    <div className="space-y-5 page-enter">
      {/* Smart Search Bar */}
      <div ref={searchContainerRef} className="relative z-30">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 h-4 w-4 text-[var(--muted-foreground)] pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="YouTube'da ara veya URL yapıştır"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSearch(query);
              if (e.key === "Escape") setShowSuggestions(false);
            }}
            placeholder="YouTube'da arayın veya video / oynatma listesi URL'si yapıştırın..."
            className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-raised)] pl-10 pr-28 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none transition-all focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]"
          />

          <div className="absolute right-2 flex items-center gap-1.5">
            {query && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Aramayı temizle"
                className="h-7 w-7 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                onClick={() => {
                  if (suggestDebounceRef.current) {
                    window.clearTimeout(suggestDebounceRef.current);
                    suggestDebounceRef.current = null;
                  }
                  suggestSeqRef.current += 1;
                  setQuery("");
                  setSuggestions([]);
                  setShowSuggestions(false);
                  searchInputRef.current?.focus();
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              size="sm"
              variant="primary"
              disabled={isBusy}
              onClick={() => handleSearch(query)}
              className="h-7 px-3 text-xs"
            >
              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Bul"}
            </Button>
          </div>
        </div>

        {/* Suggestion Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute top-12 left-0 right-0 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] overflow-hidden divide-y divide-[var(--border)] backdrop-blur-md">
            {suggestions.map((sug, i) => (
              <button
                key={`${sug}-${i}`}
                type="button"
                className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-xs text-[var(--foreground)] hover:bg-[var(--surface-hover)] focus:bg-[var(--surface-hover)] focus:outline-none cursor-pointer transition-colors"
                onClick={() => {
                  setQuery(sug);
                  handleSearch(sug);
                }}
              >
                <Search className="h-3.5 w-3.5 text-[var(--muted-foreground)] shrink-0" />
                <span className="truncate">{sug}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bulk Selection Floating Action Bar */}
      {selectedIds.size > 0 && (
        <div className="sticky top-0 z-20 flex items-center justify-between p-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-raised)] shadow-[var(--shadow-lg)] backdrop-blur-lg animate-[fade-in_160ms_ease-out]">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[var(--foreground)]">
              {selectedIds.size} video seçildi
            </span>
            <div className="h-4 w-px bg-[var(--border)]" />
            <Button size="sm" variant="ghost" onClick={selectAll} className="h-7 text-xs">
              <CheckSquare className="h-3.5 w-3.5 mr-1 text-[var(--primary)]" /> Tümünü Seç
            </Button>
            <Button size="sm" variant="ghost" onClick={deselectAll} className="h-7 text-xs">
              <Square className="h-3.5 w-3.5 mr-1" /> Temizle
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="gap-1.5 h-8 text-xs bg-[var(--surface)]"
              onClick={() => handleBulkDownload("audio")}
            >
              <Music className="h-3.5 w-3.5 text-emerald-400" />
              <span>{bulkAudioLabel}</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="gap-1.5 h-8 text-xs"
              onClick={() => handleBulkDownload("video")}
            >
              <Video className="h-3.5 w-3.5" />
              <span>{bulkVideoLabel}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            {results.length > 0 ? `Sonuçlar (${results.length} video)` : "Keşfet"}
          </h2>
        </div>

        {results.length > 0 && selectedIds.size === 0 && (
          <Button size="sm" variant="ghost" onClick={selectAll} className="h-7 text-[11px] text-[var(--muted-foreground)]">
            <CheckSquare className="h-3 w-3 mr-1" /> Tümünü İşaretle
          </Button>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="aspect-video animate-pulse bg-[var(--surface-subtle)] border-[var(--border)]" />
          ))}
        </div>
      )}

      {/* Video Cards Grid */}
      {!loading && results.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {results.map((video) => (
            <MediaCard
              key={video.id}
              video={video}
              isSelected={selectedIds.has(video.id)}
              onToggleSelect={toggleSelect}
              onQuickDownload={handleQuickDownload}
              onOpenInspect={handleOpenInspect}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && results.length === 0 && (
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-[var(--primary)]" />}
          title="Henüz Arama Yapılmadı"
          body="Yukarıdaki arama çubuğunu kullanarak müzik, video veya sanatçı arayabilir veya doğrudan YouTube bağlantısı yapıştırabilirsiniz."
        />
      )}

      {/* Load More Button */}
      {continuationToken && results.length > 0 && (
        <div className="pt-4 pb-8 flex justify-center">
          <Button
            variant="secondary"
            disabled={loading || loadingMore}
            onClick={handleLoadMore}
            className="h-9 px-6 text-xs gap-2"
          >
            {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Daha Fazla Video Yükle</span>
          </Button>
        </div>
      )}

      {/* Format & Stream Selection Modal */}
      <FormatModal
        open={formatModalOpen}
        onOpenChange={setFormatModalOpen}
        video={inspectVideo}
        inspection={inspection}
        loadingInspection={loadingInspection}
        onEnqueue={async (payload) => {
          try {
            await onEnqueueBatch([payload]);
            onToast(`"${payload.title.slice(0, 30)}..." kuyruğa alındı!`, "success");
          } catch (err: unknown) {
            onToast(`Kuyruğa eklenemedi: ${getErrorMessage(err)}`, "danger");
            throw err;
          }
        }}
      />

      {/* Playlist Batch Inspection Drawer */}
      <PlaylistDrawer
        open={playlistDrawerOpen}
        onOpenChange={setPlaylistDrawerOpen}
        playlist={playlistInfo}
        settings={settings}
        onEnqueueBatch={async (items) => {
          try {
            await onEnqueueBatch(items);
            onToast(`${items.length} video oynatma listesinden sıraya alındı!`, "success");
          } catch (err: unknown) {
            onToast(`Oynatma listesi kuyruğa eklenemedi: ${getErrorMessage(err)}`, "danger");
            throw err;
          }
        }}
      />
    </div>
  );
}
