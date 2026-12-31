import { useState } from "react";
import { ListVideo, Loader2, Plus } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { PlaylistDrawer } from "@/components/playlist-drawer";
import { api } from "@/lib/native";
import type { AppSettings, EnqueuePayload, PlaylistInfo } from "@/types";

type Props = {
  settings?: AppSettings | null;
  onEnqueueBatch: (items: EnqueuePayload[]) => Promise<void>;
  onToast: (msg: string, tone?: "success" | "danger") => void;
};

function isValidPlaylistUrl(raw: string): boolean {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const isYtHost =
      host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
    return isYtHost && parsed.searchParams.has("list");
  } catch {
    return false;
  }
}

export function PlaylistsScreen({ settings, onEnqueueBatch, onToast }: Props) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [playlist, setPlaylist] = useState<PlaylistInfo | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const audioFormat = settings?.defaultAudioFormat || "mp3";
  const audioQuality = settings?.defaultAudioQuality || "320";
  const videoQuality = settings?.defaultVideoQuality || "1080";
  const audioLabel =
    audioFormat === "flac" ? "FLAC" : `${audioQuality}k ${audioFormat.toUpperCase()}`;
  const videoLabel = videoQuality === "best" ? "En İyi MP4" : `${videoQuality}p MP4`;

  const handleInspect = async () => {
    if (loading) return;
    const trimmed = url.trim();
    if (!trimmed) return;

    if (!isValidPlaylistUrl(trimmed)) {
      onToast("Lütfen geçerli bir YouTube oynatma listesi bağlantısı girin.", "danger");
      return;
    }

    setLoading(true);
    try {
      const info = await api.inspectPlaylist(trimmed);
      setPlaylist(info);
      setDrawerOpen(true);
      setUrl("");
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : String(err), "danger");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 page-enter max-w-4xl mx-auto">
      {/* Playlist Hero Input Card */}
      <Card className="p-6 border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <ListVideo className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">Oynatma Listesi Toplu İndirici</h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              YouTube albüm veya çalma listesi bağlantısını yapıştırın, saniyeler içinde tüm parçaları tek tek seçerek indirin.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Input
            aria-label="Oynatma listesi bağlantısı"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !loading) handleInspect();
            }}
            placeholder="https://www.youtube.com/playlist?list=PL..."
            className="h-10 text-xs"
          />
          <Button
            variant="primary"
            disabled={loading || !url.trim()}
            onClick={handleInspect}
            className="h-10 px-5 text-xs shrink-0 gap-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>Listeyi Çözümle</span>
          </Button>
        </div>
      </Card>

      {/* Feature Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 border-[var(--border)] bg-[var(--surface-subtle)] space-y-2">
          <span className="text-[11px] font-bold text-[var(--primary)] uppercase tracking-wider">Hızlı Çözümleme</span>
          <h4 className="text-xs font-semibold text-[var(--foreground)]">Anında Video Ayrıştırma</h4>
          <p className="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
            100+ videoluk çalma listeleri bile saniyeler içinde adları, süreleri ve kapak resimleriyle ayrıştırılır.
          </p>
        </Card>

        <Card className="p-4 border-[var(--border)] bg-[var(--surface-subtle)] space-y-2">
          <span className="text-[11px] font-bold text-[var(--primary)] uppercase tracking-wider">Seçici İndirme</span>
          <h4 className="text-xs font-semibold text-[var(--foreground)]">İstediğini Seç veya Çıkar</h4>
          <p className="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
            Listedeki tüm videoları indirmek zorunda değilsiniz. Çekmeceden sadece istediğiniz şarkıları seçip kuyruğa ekleyebilirsiniz.
          </p>
        </Card>

        <Card className="p-4 border-[var(--border)] bg-[var(--surface-subtle)] space-y-2">
          <span className="text-[11px] font-bold text-[var(--primary)] uppercase tracking-wider">Toplu Format</span>
          <h4 className="text-xs font-semibold text-[var(--foreground)]">{audioLabel} veya {videoLabel}</h4>
          <p className="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
            Tek tıkla tüm albümü {audioLabel} formatına dönüştürüp etiketleri ve albüm kapağını otomatik yerleştirin.
          </p>
        </Card>
      </div>

      {/* Drawer Component */}
      <PlaylistDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        playlist={playlist}
        settings={settings}
        onEnqueueBatch={async (items) => {
          try {
            await onEnqueueBatch(items);
            onToast(`${items.length} video oynatma listesinden sıraya alındı!`, "success");
          } catch (err: unknown) {
            onToast(
              `Oynatma listesi kuyruğa eklenemedi: ${err instanceof Error ? err.message : String(err)}`,
              "danger"
            );
            throw err;
          }
        }}
      />
    </div>
  );
}
