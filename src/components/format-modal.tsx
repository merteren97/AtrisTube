import { useEffect, useState } from "react";
import { Check, Download, Loader2, Music, Video } from "lucide-react";
import { Badge, Button, Dialog } from "@/components/ui";
import type { EnqueuePayload, MediaInspectionResult, VideoSearchResult } from "@/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  video: VideoSearchResult | null;
  inspection: MediaInspectionResult | null;
  loadingInspection: boolean;
  onEnqueue: (payload: EnqueuePayload) => void;
};

export function FormatModal({
  open,
  onOpenChange,
  video,
  inspection,
  loadingInspection,
  onEnqueue,
}: Props) {
  const [activeTab, setActiveTab] = useState<"video" | "audio">("video");
  const [videoQuality, setVideoQuality] = useState<string>("1080");
  const [videoContainer, setVideoContainer] = useState<string>("mp4");
  const [audioFormat, setAudioFormat] = useState<string>("mp3");
  const [audioQuality, setAudioQuality] = useState<string>("320");

  useEffect(() => {
    setActiveTab("video");
    setVideoQuality("1080");
    setVideoContainer("mp4");
    setAudioFormat("mp3");
    setAudioQuality("320");
  }, [video?.id]);

  if (!video) return null;

  const handleConfirm = () => {
    if (activeTab === "video") {
      onEnqueue({
        videoId: video.id,
        title: video.title,
        url: video.url,
        thumbnail: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
        author: video.channelTitle,
        duration: video.duration,
        formatType: "video",
        targetFormat: videoContainer,
        targetQuality: videoQuality,
      });
    } else {
      onEnqueue({
        videoId: video.id,
        title: video.title,
        url: video.url,
        thumbnail: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
        author: video.channelTitle,
        duration: video.duration,
        formatType: "audio",
        targetFormat: audioFormat,
        targetQuality: audioQuality,
      });
    }
    onOpenChange(false);
  };

  const videoPresets = [
    { id: "2160", label: "4K Ultra HD (2160p)", badge: "4K" },
    { id: "1440", label: "2K Quad HD (1440p)", badge: "2K" },
    { id: "1080", label: "Full HD (1080p · 60fps)", badge: "1080p", recommended: true },
    { id: "720", label: "HD (720p)", badge: "720p" },
    { id: "480", label: "Standart (480p · Veri Tasarrufu)", badge: "480p" },
    { id: "best", label: "Mümkün Olan En Yüksek Akış", badge: "Max" },
  ];

  const audioFormats = [
    { id: "mp3", label: "MP3 (En Yaygın & Uyumlu)", ext: ".mp3", desc: "Evrensel oynatıcı desteği + ID3 kapağı" },
    { id: "m4a", label: "M4A / AAC (Apple & Orijinal)", ext: ".m4a", desc: "YouTube orijinal AAC ses akışı, transcode yok" },
    { id: "opus", label: "OPUS (Doğal YouTube Akışı)", ext: ".opus", desc: "En saf YouTube ses kalitesi" },
    { id: "flac", label: "FLAC (Kayıpsız Stüdyo)", ext: ".flac", desc: "Yüksek sadakatli kayıpsız ses" },
  ];

  const audioBitrates = [
    { id: "320", label: "320 kbps (CBR / En Yüksek)", desc: "Maksimum berraklık ve dinamik aralık" },
    { id: "256", label: "256 kbps (Yüksek Kalite)", desc: "Stüdyo standartlarına yakın" },
    { id: "192", label: "192 kbps (Standart Kalite)", desc: "Optimum dosya boyutu / ses dengesi" },
    { id: "128", label: "128 kbps (Kompakt)", desc: "Düşük boyutlu hızlı indirme" },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="İndirme Formatı ve Kalitesi Seç"
      description="Medya akışını videoya veya yüksek kaliteli ses dosyasına dönüştürün."
      maxWidth="min(600px, calc(100vw - 32px))"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Vazgeç
          </Button>
          <Button variant="primary" onClick={handleConfirm} className="gap-2">
            <Download className="h-4 w-4" />
            <span>Kuyruğa Ekle</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Media Preview Card */}
        <div className="flex gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
          <img
            src={video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
            alt={video.title}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
            }}
            className="w-24 h-14 rounded-lg object-cover bg-[var(--surface-raised)] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <h4 className="text-[12px] font-semibold text-[var(--foreground)] line-clamp-1">{video.title}</h4>
            <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">{video.channelTitle}</p>
            <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--muted-foreground)]">
              <span>Süre: {video.duration}</span>
              {video.viewCountText && <span>• {video.viewCountText}</span>}
              {loadingInspection && (
                <span className="inline-flex items-center gap-1 text-[var(--info)]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Akışlar taranıyor
                </span>
              )}
              {!loadingInspection && inspection && inspection.formats.length > 0 && (
                <span className="text-[var(--success)]">• {inspection.formats.length} akış bulundu</span>
              )}
            </div>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)]">
          <button
            type="button"
            onClick={() => setActiveTab("video")}
            aria-pressed={activeTab === "video"}
            className={`flex items-center justify-center gap-2 h-8 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "video"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span>Video Olarak İndir</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("audio")}
            aria-pressed={activeTab === "audio"}
            className={`flex items-center justify-center gap-2 h-8 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "audio"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            <span>Ses / Müzik Olarak İndir</span>
          </button>
        </div>

        {/* Video Options Tab */}
        {activeTab === "video" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--foreground)]">Çözünürlük Seçin</span>
              <div className="flex items-center gap-1 bg-[var(--surface-raised)] p-0.5 rounded-md border border-[var(--border)]">
                <button
                  type="button"
                  aria-pressed={videoContainer === "mp4"}
                  onClick={() => setVideoContainer("mp4")}
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                    videoContainer === "mp4" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
                  }`}
                >
                  MP4
                </button>
                <button
                  type="button"
                  aria-pressed={videoContainer === "mkv"}
                  onClick={() => setVideoContainer("mkv")}
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                    videoContainer === "mkv" ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--muted-foreground)]"
                  }`}
                >
                  MKV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Video çözünürlüğü">
              {videoPresets.map((preset) => {
                const isSelected = videoQuality === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setVideoQuality(preset.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
                      isSelected
                        ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                        : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-4 h-4 rounded-full border grid place-items-center ${
                          isSelected ? "border-[var(--primary)] bg-[var(--primary)]" : "border-[var(--border-strong)]"
                        }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[var(--primary-foreground)]" />}
                      </div>
                      <span className="text-xs font-medium text-[var(--foreground)]">{preset.label}</span>
                    </div>
                    <Badge tone={isSelected ? "info" : "neutral"}>{preset.badge}</Badge>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Audio Options Tab */}
        {activeTab === "audio" && (
          <div className="space-y-3">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block mb-2">Ses Formatı</span>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Ses formatı">
                {audioFormats.map((fmt) => {
                  const isSelected = audioFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setAudioFormat(fmt.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
                        isSelected
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--foreground)]">{fmt.label}</span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-[var(--primary)]" />}
                      </div>
                      <p className="text-[10px] text-[var(--muted-foreground)] mt-1">{fmt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {audioFormat === "mp3" && (
              <div>
                <span className="text-xs font-semibold text-[var(--foreground)] block mb-2">MP3 Bitrate Kalitesi</span>
                <div className="grid grid-cols-1 gap-1.5" role="radiogroup" aria-label="MP3 bitrate kalitesi">
                  {audioBitrates.map((br) => {
                    const isSelected = audioQuality === br.id;
                    return (
                      <button
                        key={br.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setAudioQuality(br.id)}
                        className={`w-full flex items-center justify-between p-2 rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
                          isSelected
                            ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                            : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)]"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-3.5 h-3.5 rounded-full border grid place-items-center ${
                              isSelected ? "border-[var(--primary)] bg-[var(--primary)]" : "border-[var(--border-strong)]"
                            }`}
                          >
                            {isSelected && <div className="w-1 h-1 rounded-full bg-[var(--primary-foreground)]" />}
                          </div>
                          <span className="text-xs font-medium text-[var(--foreground)]">{br.label}</span>
                        </div>
                        <span className="text-[10px] text-[var(--muted-foreground)]">{br.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
