import { Check, CheckCircle2, Music, Sliders, Video } from "lucide-react";
import { Button, Card, Tooltip } from "@/components/ui";
import type { VideoSearchResult } from "@/types";

type Props = {
  video: VideoSearchResult;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onQuickDownload: (video: VideoSearchResult, formatType: "video" | "audio") => void;
  onOpenInspect: (video: VideoSearchResult) => void;
};

export function MediaCard({
  video,
  isSelected,
  onToggleSelect,
  onQuickDownload,
  onOpenInspect,
}: Props) {
  const thumbUrl =
    video.thumbnails?.[video.thumbnails.length - 1]?.url ||
    video.thumbnails?.[0]?.url ||
    `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;

  return (
    <Card className="media-card group overflow-hidden border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-hover)] transition-all duration-200 flex flex-col">
      {/* Thumbnail Container */}
      <div className="media-thumbnail-container relative aspect-video w-full bg-[var(--surface-raised)] select-none">
        <img
          src={thumbUrl}
          alt={video.title}
          loading="lazy"
          className="w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
          }}
        />

        {/* Selection Checkbox */}
        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={isSelected ? `${video.title} seçimini kaldır` : `${video.title} seç`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(video.id);
          }}
          className={`selection-box absolute top-2.5 left-2.5 z-10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
            isSelected ? "selection-box-active" : "bg-black/50 border-white/30 backdrop-blur-sm"
          }`}
          title={isSelected ? "Seçimi kaldır" : "Seç"}
        >
          {isSelected && <Check className="h-3.5 w-3.5 text-[var(--primary-foreground)]" strokeWidth={3} />}
        </button>

        {/* Duration badge */}
        <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-sm text-[11px] font-mono font-medium text-white shadow">
          {video.duration}
        </div>
      </div>

      {/* Content */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold leading-snug">
            <button
              type="button"
              className="text-left text-[var(--foreground)] line-clamp-2 group-hover:text-[var(--primary)] transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              onClick={() => onOpenInspect(video)}
              title={video.title}
            >
              {video.title}
            </button>
          </h3>

          <div className="flex items-center gap-1.5 mt-2 text-[11px] text-[var(--muted-foreground)]">
            <span className="truncate max-w-[160px] font-medium text-[var(--foreground)]/80">
              {video.channelTitle}
            </span>
            {video.isVerified && (
              <CheckCircle2 className="h-3 w-3 text-sky-400 shrink-0" />
            )}
          </div>

          <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--muted-foreground)]">
            {video.viewCountText && <span>{video.viewCountText}</span>}
            {video.viewCountText && video.publishedTimeText && <span>•</span>}
            {video.publishedTimeText && <span>{video.publishedTimeText}</span>}
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 flex-1">
            <Tooltip content="En iyi MP4 kalitesinde hızlı indir">
              <Button
                size="sm"
                variant="secondary"
                className="flex-1 h-7 text-[11px] px-2 bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]"
                onClick={() => onQuickDownload(video, "video")}
              >
                <Video className="h-3 w-3 text-sky-400" />
                <span>MP4</span>
              </Button>
            </Tooltip>

            <Tooltip content="Ses olarak hızlı indir">
              <Button
                size="sm"
                variant="secondary"
                className="flex-1 h-7 text-[11px] px-2 bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]"
                onClick={() => onQuickDownload(video, "audio")}
              >
                <Music className="h-3 w-3 text-emerald-400" />
                <span>MP3</span>
              </Button>
            </Tooltip>
          </div>

          <Tooltip content="Tüm format ve çözünürlükleri incele">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Format ve çözünürlükleri incele"
              className="h-7 w-7 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              onClick={() => onOpenInspect(video)}
            >
              <Sliders className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
        </div>
      </div>
    </Card>
  );
}
