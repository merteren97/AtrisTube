import { useEffect, useRef, useState } from "react";
import {
  Download,
  Folder,
  HardDrive,
  Layers,
  Loader2,
  RefreshCw,
  Sliders,
  Sparkles,
} from "lucide-react";
import { Badge, Button, Card, Field, Input, Switch } from "@/components/ui";
import { api, subscribeAppUpdateProgress, subscribeEngineInstallProgress } from "@/lib/native";
import type {
  AppSettings,
  AppUpdateInfo,
  AppUpdateProgressEvent,
  EngineInstallProgressEvent,
  EngineStatus,
} from "@/types";

type Props = {
  settings: AppSettings;
  engineStatus?: EngineStatus;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onRefreshEngineStatus?: () => Promise<void>;
  onToast: (msg: string, tone?: "success" | "danger") => void;
};

export function SettingsScreen({
  settings: initialSettings,
  engineStatus,
  onSaveSettings,
  onRefreshEngineStatus,
  onToast,
}: Props) {
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [updatingYtdlp, setUpdatingYtdlp] = useState(false);
  const [installingFfmpeg, setInstallingFfmpeg] = useState(false);
  const [engineProgress, setEngineProgress] = useState<EngineInstallProgressEvent | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo>({
    configured: true,
    updateAvailable: false,
    currentVersion: "1.0.0",
  });
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [installingAppUpdate, setInstallingAppUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<AppUpdateProgressEvent | null>(null);
  const [checkedOnce, setCheckedOnce] = useState(false);
  const settingsRef = useRef<AppSettings>(initialSettings);

  useEffect(() => {
    settingsRef.current = initialSettings;
    setSettings(initialSettings);
  }, [initialSettings]);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    let unlistenEngine: (() => void) | undefined;

    void api
      .checkAppUpdate()
      .then((info) => {
        if (!active) return;
        setUpdateInfo(info);
        setCheckedOnce(true);
      })
      .catch(() => {
        // Keep silent on initial background check
      });

    void subscribeAppUpdateProgress((event) => {
      if (!active) return;
      setUpdateProgress(event);
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    void subscribeEngineInstallProgress((event) => {
      if (!active) return;
      if (event.phase === "done") {
        setEngineProgress(null);
      } else {
        setEngineProgress(event);
      }
    }).then((fn) => {
      if (active) {
        unlistenEngine = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      unlisten?.();
      unlistenEngine?.();
    };
  }, []);

  const handleSave = async (patch: Partial<AppSettings>) => {
    const previous = settingsRef.current;
    const updated: AppSettings = { ...previous, ...patch };
    settingsRef.current = updated;
    setSettings(updated);
    setSaving(true);
    try {
      await onSaveSettings(updated);
      onToast("Ayarlar kaydedildi", "success");
    } catch (err: unknown) {
      settingsRef.current = previous;
      setSettings(previous);
      onToast("Ayarlar kaydedilemedi: " + String(err), "danger");
    } finally {
      setSaving(false);
    }
  };

  const handleSelectFolder = async (type: "video" | "audio") => {
    try {
      const selected = await api.selectFolder();
      if (selected) {
        await handleSave({
          [type === "video" ? "videoDownloadDir" : "audioDownloadDir"]: selected,
        });
      }
    } catch (err: unknown) {
      onToast("Klasör seçilemedi: " + String(err), "danger");
    }
  };

  const handleUpdateEngine = async () => {
    setUpdatingYtdlp(true);
    setEngineProgress({ component: "ytdlp", phase: "downloading", downloadedBytes: 0 });
    try {
      const res = await api.updateYtdlp();
      await onRefreshEngineStatus?.();
      onToast(`yt-dlp hazır (${res || "güncel"})`, "success");
    } catch (err: unknown) {
      onToast("yt-dlp kurulum/güncelleme hatası: " + String(err), "danger");
    } finally {
      setUpdatingYtdlp(false);
      setEngineProgress(null);
    }
  };

  const handleInstallFfmpeg = async () => {
    setInstallingFfmpeg(true);
    setEngineProgress({ component: "ffmpeg", phase: "downloading", downloadedBytes: 0 });
    try {
      const ver = await api.installFfmpeg();
      await onRefreshEngineStatus?.();
      onToast(`FFmpeg kuruldu (${ver})`, "success");
    } catch (err: unknown) {
      onToast("FFmpeg kurulum hatası: " + String(err), "danger");
    } finally {
      setInstallingFfmpeg(false);
      setEngineProgress(null);
    }
  };

  const handleInstallMissingEngines = async () => {
    if (!engineStatus?.ytdlpReady) {
      await handleUpdateEngine();
    }
    if (!engineStatus?.ffmpegReady) {
      await handleInstallFfmpeg();
    }
  };

  const handleCheckAppUpdate = async () => {
    setCheckingAppUpdate(true);
    try {
      const info = await api.checkAppUpdate();
      setUpdateInfo(info);
      setCheckedOnce(true);
      if (!info.configured) {
        onToast("Yerel derlemede otomatik güncelleme devre dışı.", "success");
      } else if (info.updateAvailable && info.latestVersion) {
        onToast(`Yeni sürüm bulundu: v${info.latestVersion}`, "success");
      } else {
        onToast("AtrisTube güncel.", "success");
      }
    } catch (err: unknown) {
      onToast("Güncelleme kontrol edilemedi: " + String(err), "danger");
    } finally {
      setCheckingAppUpdate(false);
    }
  };

  const handleInstallAppUpdate = async () => {
    setInstallingAppUpdate(true);
    setUpdateProgress({ downloadedBytes: 0, phase: "downloading" });
    try {
      await api.installAppUpdate();
    } catch (err: unknown) {
      setUpdateProgress(null);
      onToast("Uygulama güncellenemedi: " + String(err), "danger");
    } finally {
      setInstallingAppUpdate(false);
    }
  };

  const updatePercent =
    updateProgress?.totalBytes && updateProgress.totalBytes > 0
      ? Math.min(100, Math.round((updateProgress.downloadedBytes / updateProgress.totalBytes) * 100))
      : null;

  const isLosslessAudio = settings.defaultAudioFormat === "flac";

  const engineBusy = updatingYtdlp || installingFfmpeg;
  const hasMissingEngine = Boolean(engineStatus && (!engineStatus.ytdlpReady || !engineStatus.ffmpegReady));
  const enginePercent =
    engineProgress?.totalBytes && engineProgress.totalBytes > 0
      ? Math.min(100, Math.round((engineProgress.downloadedBytes / engineProgress.totalBytes) * 100))
      : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 page-enter pb-12">
      {saving && (
        <div
          aria-live="polite"
          className="flex items-center justify-end gap-1.5 text-[11px] text-[var(--muted-foreground)] -mb-3"
        >
          <Loader2 className="h-3 w-3 animate-spin text-[var(--primary)]" />
          <span>Kaydediliyor...</span>
        </div>
      )}

      {/* Engine Status Card */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--foreground)]">İndirme Motoru ve Bağımlılıklar</h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                Video/ses indirme (yt-dlp) ve 1080p+/MP3/FLAC birleştirme &amp; dönüştürme (FFmpeg) bileşenleri
              </p>
            </div>
          </div>

          {hasMissingEngine && (
            <Button
              size="sm"
              variant="primary"
              disabled={engineBusy}
              onClick={handleInstallMissingEngines}
              className="gap-2 text-xs h-8 shrink-0"
            >
              {engineBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Eksikleri Kur</span>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--foreground)]">yt-dlp Motoru</span>
                <Badge tone={engineStatus?.ytdlpReady ? "success" : "danger"}>
                  {engineStatus?.ytdlpReady ? "Hazır" : "Eksik"}
                </Badge>
              </div>
              <span className="text-[11px] text-[var(--muted-foreground)] font-mono block truncate mt-0.5">
                {engineStatus?.ytdlpReady ? `Sürüm ${engineStatus.ytdlpVersion}` : "YouTube arama ve indirme için gerekli"}
              </span>
            </div>
            <Button
              size="sm"
              variant={engineStatus?.ytdlpReady ? "secondary" : "primary"}
              disabled={engineBusy}
              onClick={handleUpdateEngine}
              className="gap-1.5 text-xs h-8 shrink-0"
            >
              {updatingYtdlp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : engineStatus?.ytdlpReady ? (
                <RefreshCw className="h-3.5 w-3.5 text-[var(--primary)]" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{engineStatus?.ytdlpReady ? "Güncelle" : "Kur"}</span>
            </Button>
          </div>

          <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--foreground)]">FFmpeg İşleyici</span>
                <Badge tone={engineStatus?.ffmpegReady ? "success" : "warning"}>
                  {engineStatus?.ffmpegReady ? "Hazır" : "Eksik"}
                </Badge>
              </div>
              <span className="text-[11px] text-[var(--muted-foreground)] font-mono block truncate mt-0.5">
                {engineStatus?.ffmpegReady ? `Sürüm ${engineStatus.ffmpegVersion}` : "MP4 birleştirme & MP3/FLAC için gerekli"}
              </span>
            </div>
            <Button
              size="sm"
              variant={engineStatus?.ffmpegReady ? "secondary" : "primary"}
              disabled={engineBusy}
              onClick={handleInstallFfmpeg}
              className="gap-1.5 text-xs h-8 shrink-0"
            >
              {installingFfmpeg ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : engineStatus?.ffmpegReady ? (
                <RefreshCw className="h-3.5 w-3.5 text-[var(--primary)]" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{engineStatus?.ffmpegReady ? "Güncelle" : "Kur"}</span>
            </Button>
          </div>
        </div>

        {engineBusy && engineProgress && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
              <span>
                {engineProgress.component === "ffmpeg" ? "FFmpeg" : "yt-dlp"}{" "}
                {engineProgress.phase === "extracting"
                  ? "arşivden çıkarılıyor..."
                  : engineProgress.phase === "verifying"
                  ? "doğrulanıyor..."
                  : "indiriliyor..."}
              </span>
              <span className="font-mono">
                {engineProgress.phase === "downloading"
                  ? enginePercent !== null
                    ? `${enginePercent}% (${(engineProgress.downloadedBytes / (1024 * 1024)).toFixed(1)} / ${((engineProgress.totalBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB)`
                    : `${(engineProgress.downloadedBytes / (1024 * 1024)).toFixed(1)} MB`
                  : engineProgress.phase === "extracting"
                  ? "Çıkarılıyor"
                  : "Doğrulanıyor"}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--track)] overflow-hidden">
              <div
                className={`h-full rounded-full bg-[var(--primary)] transition-all duration-200 ${
                  engineProgress.phase !== "downloading" || enginePercent === null ? "progress-indeterminate w-2/5" : ""
                }`}
                style={
                  engineProgress.phase === "downloading" && enginePercent !== null
                    ? { width: `${enginePercent}%` }
                    : undefined
                }
              />
            </div>
          </div>
        )}
      </Card>

      {/* App Updates Card */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--foreground)]">
                  Uygulama Güncellemeleri (AtrisTube)
                </h3>
                <Badge tone={updateInfo.updateAvailable ? "success" : "neutral"}>
                  v{updateInfo.currentVersion}
                </Badge>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                GitHub Releases üzerinden imzalı otomatik uygulama güncellemeleri
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={checkingAppUpdate || installingAppUpdate}
              onClick={handleCheckAppUpdate}
              className="gap-2 text-xs h-8"
            >
              {checkingAppUpdate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[var(--primary)]" />
              )}
              <span>Güncellemeleri Kontrol Et</span>
            </Button>

            {updateInfo.configured && updateInfo.updateAvailable && (
              <Button
                size="sm"
                variant="primary"
                disabled={installingAppUpdate}
                onClick={handleInstallAppUpdate}
                className="gap-2 text-xs h-8"
              >
                {installingAppUpdate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>İndir ve Yeniden Başlat</span>
              </Button>
            )}
          </div>
        </div>

        {!updateInfo.configured ? (
          <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs text-[var(--muted-foreground)]">
            Yerel geliştirme derlemesi — imzalı GitHub Release sürümlerinde otomatik güncelleme aktiftir.
          </div>
        ) : updateInfo.updateAvailable ? (
          <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--foreground)]">
                Yeni sürüm mevcut: v{updateInfo.latestVersion}
              </span>
              {updateInfo.pubDate && (
                <span className="text-[11px] text-[var(--muted-foreground)] font-mono">
                  {updateInfo.pubDate.slice(0, 10)}
                </span>
              )}
            </div>
            {updateInfo.notes && (
              <p className="text-xs text-[var(--muted-foreground)] whitespace-pre-line">
                {updateInfo.notes}
              </p>
            )}
          </div>
        ) : checkedOnce ? (
          <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs text-[var(--muted-foreground)]">
            AtrisTube güncel (v{updateInfo.currentVersion}).
          </div>
        ) : null}

        {installingAppUpdate && updateProgress && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
              <span>
                {updateProgress.phase === "installing"
                  ? "Güncelleme kuruluyor ve yeniden başlatılıyor..."
                  : "Güncelleme indiriliyor..."}
              </span>
              <span className="font-mono">
                {updatePercent !== null
                  ? `${updatePercent}%`
                  : `${(updateProgress.downloadedBytes / (1024 * 1024)).toFixed(1)} MB`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--surface-raised)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-all duration-200"
                style={{ width: `${updatePercent ?? 35}%` }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Default Quality & Formats Card */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--foreground)]">Varsayılan İndirme Kalitesi ve Format Tercihleri</h3>
            <p className="text-xs text-[var(--muted-foreground)]">
              Hızlı indirme butonlarında (⚡ MP4 / ⚡ MP3) veya oynatma listesi aktarımlarında geçerli genel kalite ayarı
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-1">
          {/* Default Video Quality */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">
                Varsayılan Video Kalitesi
              </span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Video bu çözünürlüğü destekliyorsa indirilir, yoksa en yakın yüksek kalite seçilir
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { val: "best", label: "En İyi" },
                  { val: "2160", label: "4K (2160p)" },
                  { val: "1440", label: "2K (1440p)" },
                  { val: "1080", label: "1080p FHD" },
                  { val: "720", label: "720p HD" },
                  { val: "480", label: "480p SD" },
                ] as const
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  aria-pressed={settings.defaultVideoQuality === item.val}
                  onClick={() => handleSave({ defaultVideoQuality: item.val })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    settings.defaultVideoQuality === item.val
                      ? "bg-[var(--primary)] text-white shadow-sm font-semibold"
                      : "bg-[var(--surface-raised)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default Audio Format */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">
                Varsayılan Ses Formatı
              </span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Ses indirmelerinde dönüştürülecek dosya formatı
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { val: "mp3", label: "MP3" },
                  { val: "m4a", label: "M4A" },
                  { val: "flac", label: "FLAC" },
                  { val: "opus", label: "OPUS" },
                ] as const
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  aria-pressed={settings.defaultAudioFormat === item.val}
                  onClick={() => handleSave({ defaultAudioFormat: item.val })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium uppercase transition-all ${
                    settings.defaultAudioFormat === item.val
                      ? "bg-[var(--primary)] text-white shadow-sm font-semibold"
                      : "bg-[var(--surface-raised)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default Audio Bitrate Quality */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">
                Varsayılan Ses Kalitesi (Bitrate)
              </span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                {isLosslessAudio
                  ? "FLAC kayıpsız bir formattır; bitrate ayarı uygulanmaz"
                  : "MP3 / M4A / OPUS ses dönüştürmesinde kullanılan ses kalitesi"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { val: "320", label: "320 kbps (Ultra)" },
                  { val: "256", label: "256 kbps (Yüksek)" },
                  { val: "192", label: "192 kbps (Normal)" },
                  { val: "128", label: "128 kbps (Hafif)" },
                ] as const
              ).map((item) => (
                <button
                  key={item.val}
                  type="button"
                  disabled={isLosslessAudio}
                  aria-pressed={!isLosslessAudio && settings.defaultAudioQuality === item.val}
                  onClick={() => handleSave({ defaultAudioQuality: item.val })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    isLosslessAudio
                      ? "bg-[var(--surface-raised)] text-[var(--muted-foreground)] border border-[var(--border)] opacity-50 cursor-not-allowed"
                      : settings.defaultAudioQuality === item.val
                        ? "bg-emerald-600 text-white shadow-sm font-semibold"
                        : "bg-[var(--surface-raised)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Download Directories */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
          <Folder className="h-4 w-4 text-[var(--primary)]" />
          <span>İndirme Klasörleri</span>
        </h3>

        <div className="space-y-3">
          <Field label="Video İndirme Klasörü" hint="MP4 ve MKV videolarının kaydedileceği dizin">
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={settings.videoDownloadDir}
                className="text-xs font-mono bg-[var(--surface-subtle)] cursor-default"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectFolder("video")}
                className="h-9 px-3 shrink-0 gap-1.5"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>Gözat</span>
              </Button>
            </div>
          </Field>

          <Field label="Ses / Müzik İndirme Klasörü" hint="MP3, M4A ve FLAC dosyalarının kaydedileceği dizin">
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={settings.audioDownloadDir}
                className="text-xs font-mono bg-[var(--surface-subtle)] cursor-default"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectFolder("audio")}
                className="h-9 px-3 shrink-0 gap-1.5"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>Gözat</span>
              </Button>
            </div>
          </Field>
        </div>
      </Card>

      {/* Queue & Network Concurrency */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--primary)]" />
          <span>Kuyruk ve Eşzamanlılık</span>
        </h3>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">
                Aynı Anda İndirilecek Video Sayısı
              </span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                YouTube hız kısıtlamalarına takılmamak için 2-3 önerilir
              </span>
            </div>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={settings.concurrency === val}
                  aria-label={`Aynı anda ${val} indirme`}
                  onClick={() => handleSave({ concurrency: val })}
                  className={`w-8 h-8 rounded-lg text-xs font-bold font-mono transition-all ${
                    settings.concurrency === val
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                      : "bg-[var(--surface-raised)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">Kuyruğu Otomatik Başlat</span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Yeni video eklendiğinde indirmeyi beklemeden başlat
              </span>
            </div>
            <Switch
              checked={settings.autoStartQueue}
              onChange={(val) => handleSave({ autoStartQueue: val })}
              label="Kuyruğu Otomatik Başlat"
            />
          </div>
        </div>
      </Card>

      {/* Metadata & Tagging */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <span>Meta Veri ve Albüm Kapağı</span>
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">ID3 Etiketlerini Otomatik Göm</span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Sanatçı adı, parça adı, albüm ve yıl bilgilerini MP3/M4A dosyasına yaz
              </span>
            </div>
            <Switch
              checked={settings.embedMetadata}
              onChange={(val) => handleSave({ embedMetadata: val })}
              label="Meta Verileri Göm"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">Albüm Kapağını (Thumbnail) Göm</span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Yüksek çözünürlüklü YouTube kapak resmini ses dosyasına kapak resmi olarak işle
              </span>
            </div>
            <Switch
              checked={settings.embedThumbnail}
              onChange={(val) => handleSave({ embedThumbnail: val })}
              label="Kapak Resmini Göm"
            />
          </div>
        </div>
      </Card>

      {/* Desktop & System Behavior */}
      <Card className="p-5 border-[var(--border)] bg-[var(--surface)] space-y-4">
        <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--primary)]" />
          <span>Masaüstü ve Bildirimler</span>
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">Sistem Bildirimleri</span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                İndirmeler tamamlandığında Windows masaüstü bildirimi gönder
              </span>
            </div>
            <Switch
              checked={settings.notificationsEnabled}
              onChange={(val) => handleSave({ notificationsEnabled: val })}
              label="Bildirimler"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <div>
              <span className="text-xs font-semibold text-[var(--foreground)] block">Kapatıldığında Tepsiye Küçült</span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Pencere kapatıldığında indirmeler arka planda sistem tepsisinde devam eder
              </span>
            </div>
            <Switch
              checked={settings.minimizeToTray}
              onChange={(val) => handleSave({ minimizeToTray: val })}
              label="Tepsiye Küçült"
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
