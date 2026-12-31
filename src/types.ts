export type AppSettings = {
  videoDownloadDir: string;
  audioDownloadDir: string;
  concurrency: number;
  defaultVideoQuality: "best" | "2160" | "1440" | "1080" | "720" | "480";
  defaultAudioFormat: "mp3" | "m4a" | "flac" | "opus";
  defaultAudioQuality: "320" | "256" | "192" | "128";
  embedMetadata: boolean;
  embedThumbnail: boolean;
  theme: "dark" | "light" | "system";
  language: "tr" | "en";
  notificationsEnabled: boolean;
  minimizeToTray: boolean;
  autoStartQueue: boolean;
};

export type ThumbnailItem = {
  url: string;
  width?: number;
  height?: number;
};

export type VideoSearchResult = {
  id: string;
  title: string;
  url: string;
  duration: string;
  durationSeconds?: number;
  channelTitle: string;
  channelUrl?: string;
  isVerified?: boolean;
  viewCount?: number;
  viewCountText?: string;
  publishedTimeText?: string;
  thumbnails: ThumbnailItem[];
};

export type PlaylistInfo = {
  id: string;
  title: string;
  url: string;
  author: string;
  videoCount: number;
  thumbnail?: string;
  items: VideoSearchResult[];
};

export type StreamFormat = {
  formatId: string;
  ext: string;
  resolution?: string;
  height?: number;
  width?: number;
  fps?: number;
  vcodec?: string;
  acodec?: string;
  filesize?: number;
  tbr?: number;
  isVideo: boolean;
  isAudio: boolean;
};

export type MediaInspectionResult = {
  id: string;
  title: string;
  duration: string;
  durationSeconds?: number;
  author: string;
  thumbnail: string;
  description?: string;
  formats: StreamFormat[];
};

export type QueueStatus =
  | "queued"
  | "preparing"
  | "downloading"
  | "processing"
  | "completed"
  | "paused"
  | "failed"
  | "cancelled";

export type QueueItem = {
  id: string;
  videoId: string;
  title: string;
  url: string;
  thumbnail: string;
  author: string;
  duration: string;
  formatType: "video" | "audio";
  targetFormat: string; // 'mp4', 'mp3', 'm4a', 'flac', etc.
  targetQuality: string; // '1080', '720', '320', etc.
  status: QueueStatus;
  orderIndex: number;
  downloadedBytes: number;
  totalBytes?: number;
  speedBps: number;
  etaSeconds?: number;
  currentPhase: string; // 'Hazırlanıyor...', 'Video indiriliyor', 'Ses birleştiriliyor', etc.
  error?: string;
  destinationPath?: string;
  createdAt: string;
  updatedAt: string;
};

export type QueueProgressEvent = {
  id: string;
  status: QueueStatus;
  downloadedBytes: number;
  totalBytes?: number;
  speedBps: number;
  etaSeconds?: number;
  currentPhase: string;
  error?: string;
  destinationPath?: string;
};

export type HistoryItem = {
  id: string;
  videoId: string;
  title: string;
  channelTitle: string;
  formatType: "video" | "audio";
  formatExt: string;
  quality: string;
  sizeBytes: number;
  destinationPath: string;
  duration: string;
  thumbnail: string;
  completedAt: string;
};

export type EngineStatus = {
  ytdlpReady: boolean;
  ytdlpVersion: string;
  ffmpegReady: boolean;
  ffmpegVersion: string;
  binPath: string;
};

export type BootstrapPayload = {
  settings: AppSettings;
  queue: QueueItem[];
  history: HistoryItem[];
  engineStatus: EngineStatus;
};

export type NavId = "discover" | "queue" | "library" | "playlists" | "settings";

export type EnqueuePayload = {
  videoId: string;
  title: string;
  url: string;
  thumbnail: string;
  author: string;
  duration: string;
  formatType: "video" | "audio";
  targetFormat: string;
  targetQuality: string;
  customDestinationDir?: string;
};

export type AppUpdateInfo = {
  configured: boolean;
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion?: string;
  notes?: string;
  pubDate?: string;
};

export type AppUpdateProgressEvent = {
  downloadedBytes: number;
  totalBytes?: number;
  phase: string;
};

export type EngineInstallProgressEvent = {
  component: "ytdlp" | "ffmpeg" | string;
  phase: "downloading" | "extracting" | "verifying" | "done" | string;
  downloadedBytes: number;
  totalBytes?: number;
};
