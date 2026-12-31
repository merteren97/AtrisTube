import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppSettings,
  AppUpdateInfo,
  AppUpdateProgressEvent,
  BootstrapPayload,
  EngineInstallProgressEvent,
  EnqueuePayload,
  HistoryItem,
  MediaInspectionResult,
  PlaylistInfo,
  QueueItem,
  QueueProgressEvent,
  VideoSearchResult,
} from "@/types";

export const isNativeRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const api = {
  bootstrap: async (): Promise<BootstrapPayload> => {
    if (!isNativeRuntime()) {
      return getMockBootstrap();
    }
    return invoke<BootstrapPayload>("bootstrap");
  },

  getSettings: async (): Promise<AppSettings> => {
    if (!isNativeRuntime()) return getMockBootstrap().settings;
    return invoke<AppSettings>("get_settings");
  },

  saveSettings: async (settings: AppSettings): Promise<AppSettings> => {
    if (!isNativeRuntime()) return settings;
    return invoke<AppSettings>("save_settings", { settings });
  },

  searchYouTube: async (
    query: string,
    continuationToken?: string
  ): Promise<{ items: VideoSearchResult[]; continuationToken?: string }> => {
    if (!isNativeRuntime()) {
      return { items: getMockSearchResults(query) };
    }
    return invoke<{ items: VideoSearchResult[]; continuationToken?: string }>("search_youtube", {
      query,
      continuationToken,
    });
  },

  getSuggestions: async (query: string): Promise<string[]> => {
    if (!isNativeRuntime() || !query.trim()) return [];
    try {
      return await invoke<string[]>("get_suggestions", { query });
    } catch {
      return [];
    }
  },

  inspectUrl: async (url: string): Promise<MediaInspectionResult> => {
    if (!isNativeRuntime()) {
      return getMockInspection(url);
    }
    return invoke<MediaInspectionResult>("inspect_url", { url });
  },

  inspectPlaylist: async (url: string): Promise<PlaylistInfo> => {
    if (!isNativeRuntime()) {
      return getMockPlaylist(url);
    }
    return invoke<PlaylistInfo>("inspect_playlist", { url });
  },

  enqueueDownloads: async (items: EnqueuePayload[]): Promise<QueueItem[]> => {
    if (!isNativeRuntime()) return [];
    return invoke<QueueItem[]>("enqueue_downloads", { items });
  },

  getQueue: async (): Promise<QueueItem[]> => {
    if (!isNativeRuntime()) return [];
    return invoke<QueueItem[]>("get_queue");
  },

  startQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("start_queue");
  },

  pauseDownload: async (id: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("pause_download", { id });
  },

  resumeDownload: async (id: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("resume_download", { id });
  },

  cancelDownload: async (id: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("cancel_download", { id });
  },

  retryDownload: async (id: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("retry_download", { id });
  },

  removeQueueItem: async (id: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("remove_queue_item", { id });
  },

  clearCompletedQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("clear_completed_queue");
  },

  pauseAllQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("pause_all_queue");
  },

  resumeAllQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("resume_all_queue");
  },

  cancelAllQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("cancel_all_queue");
  },

  clearAllQueue: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("clear_all_queue");
  },

  getHistory: async (): Promise<HistoryItem[]> => {
    if (!isNativeRuntime()) return [];
    return invoke<HistoryItem[]>("get_history");
  },

  clearHistory: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("clear_history");
  },

  selectFolder: async (): Promise<string | null> => {
    if (!isNativeRuntime()) return null;
    return invoke<string | null>("select_folder");
  },

  openFile: async (path: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("open_file", { path });
  },

  openFolder: async (path: string): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("open_folder", { path });
  },

  checkYtdlpUpdate: async (): Promise<{
    updateAvailable: boolean;
    currentVersion: string;
    latestVersion: string;
  }> => {
    if (!isNativeRuntime()) {
      return { updateAvailable: false, currentVersion: "2026.03.01", latestVersion: "2026.03.01" };
    }
    return invoke<{
      updateAvailable: boolean;
      currentVersion: string;
      latestVersion: string;
    }>("check_ytdlp_update");
  },

  updateYtdlp: async (): Promise<string> => {
    if (!isNativeRuntime()) return "Mock updated";
    return invoke<string>("update_ytdlp");
  },

  installFfmpeg: async (): Promise<string> => {
    if (!isNativeRuntime()) return "7.1-mock";
    return invoke<string>("install_ffmpeg");
  },

  checkAppUpdate: async (): Promise<AppUpdateInfo> => {
    if (!isNativeRuntime()) {
      return {
        configured: false,
        updateAvailable: false,
        currentVersion: "1.0.0",
      };
    }
    return invoke<AppUpdateInfo>("check_app_update");
  },

  installAppUpdate: async (): Promise<void> => {
    if (!isNativeRuntime()) return;
    return invoke<void>("install_app_update");
  },
};

export async function subscribeAppUpdateProgress(
  callback: (event: AppUpdateProgressEvent) => void
): Promise<() => void> {
  if (!isNativeRuntime()) {
    return () => undefined;
  }

  return listen<AppUpdateProgressEvent>("app-update-progress", (e) => {
    callback(e.payload);
  });
}

export async function subscribeEngineInstallProgress(
  callback: (event: EngineInstallProgressEvent) => void
): Promise<() => void> {
  if (!isNativeRuntime()) {
    return () => undefined;
  }

  return listen<EngineInstallProgressEvent>("engine-install-progress", (e) => {
    callback(e.payload);
  });
}

export async function subscribeNativeEvents(listeners: {
  onQueueProgress?: (event: QueueProgressEvent) => void;
  onQueueUpdated?: (queue: QueueItem[]) => void;
}): Promise<() => void> {
  if (!isNativeRuntime()) {
    return () => undefined;
  }

  const unlistenFns: UnlistenFn[] = [];

  if (listeners.onQueueProgress) {
    const un = await listen<QueueProgressEvent>("queue-progress", (e) => {
      listeners.onQueueProgress?.(e.payload);
    });
    unlistenFns.push(un);
  }

  if (listeners.onQueueUpdated) {
    const un = await listen<QueueItem[]>("queue-updated", (e) => {
      listeners.onQueueUpdated?.(e.payload);
    });
    unlistenFns.push(un);
  }

  return () => {
    for (const fn of unlistenFns) {
      fn();
    }
  };
}

// Fallback mocks when testing in browser outside Tauri
function getMockBootstrap(): BootstrapPayload {
  return {
    settings: {
      videoDownloadDir: "C:\\Users\\User\\Downloads\\Videos",
      audioDownloadDir: "C:\\Users\\User\\Downloads\\Music",
      concurrency: 2,
      defaultVideoQuality: "1080",
      defaultAudioFormat: "mp3",
      defaultAudioQuality: "320",
      embedMetadata: true,
      embedThumbnail: true,
      theme: "dark",
      language: "tr",
      notificationsEnabled: true,
      minimizeToTray: false,
      autoStartQueue: true,
    },
    queue: [],
    history: [],
    engineStatus: {
      ytdlpReady: true,
      ytdlpVersion: "2026.03.01",
      ffmpegReady: true,
      ffmpegVersion: "7.1",
      binPath: "C:\\Users\\User\\AppData\\Local\\AtrisTube\\bin",
    },
  };
}

function getMockSearchResults(query: string): VideoSearchResult[] {
  return [
    {
      id: "dQw4w9WgXcQ",
      title: `${query} - Örnek Yüksek Kaliteli Müzik Videosu (Remastered 4K)`,
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      duration: "3:33",
      durationSeconds: 213,
      channelTitle: "Official Artist Channel",
      channelUrl: "https://www.youtube.com/@OfficialArtist",
      isVerified: true,
      viewCount: 1542000000,
      viewCountText: "1,5 Mr görüntüleme",
      publishedTimeText: "3 yıl önce",
      thumbnails: [
        { url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600", width: 600, height: 338 },
      ],
    },
  ];
}

function getMockInspection(url: string): MediaInspectionResult {
  return {
    id: "mock1",
    title: "Örnek Video İnceleme Sonucu",
    duration: "4:15",
    durationSeconds: 255,
    author: "Sanatçı Kanalı",
    thumbnail: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600",
    formats: [
      { formatId: "137+140", ext: "mp4", resolution: "1080p (60fps)", height: 1080, fps: 60, isVideo: true, isAudio: true },
      { formatId: "140", ext: "m4a", resolution: "Audio (128kbps)", isVideo: false, isAudio: true },
    ],
  };
}

function getMockPlaylist(url: string): PlaylistInfo {
  return {
    id: "PLmock1",
    title: "En Popüler Müzikler 2026",
    url,
    author: "Top Tracks",
    videoCount: 25,
    items: [],
  };
}
