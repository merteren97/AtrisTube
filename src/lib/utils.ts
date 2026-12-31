import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { QueueStatus } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(value?: number | null): string {
  if (value === undefined || value === null || !Number.isFinite(value) || value < 0) return "—";
  if (value === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** index;
  return `${amount.toLocaleString("tr-TR", { maximumFractionDigits: index === 0 ? 0 : amount >= 100 ? 0 : amount >= 10 ? 1 : 2 })} ${units[index]}`;
}

export function formatSpeed(value?: number | null): string {
  return value && value > 0 ? `${formatBytes(value)}/sn` : "—";
}

export function formatEta(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "—";
  if (seconds < 60) return `${Math.round(seconds)} sn`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remSec = Math.round(seconds % 60);
  if (hours > 0) {
    return `${hours} sa ${minutes} dk`;
  }
  return remSec > 0 ? `${minutes} dk ${remSec} sn` : `${minutes} dk`;
}

export function formatDuration(seconds?: number | string | null): string {
  if (seconds === undefined || seconds === null) return "0:00";
  if (typeof seconds === "string") {
    const trimmed = seconds.trim();
    if (!trimmed) return "0:00";
    if (trimmed.includes(":")) return trimmed;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return "0:00";
    seconds = parsed;
  }
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatViews(views?: number | null): string {
  if (views === undefined || views === null || Number.isNaN(views)) return "";
  if (views >= 1_000_000_000) {
    return `${(views / 1_000_000_000).toFixed(1).replace(".", ",")} Mr`;
  }
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(".", ",")} Mn`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1).replace(".", ",")} B`;
  }
  return views.toLocaleString("tr-TR");
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function percentage(downloaded: number, total?: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, (downloaded / total) * 100));
}

export function truncate(value: string, size = 60): string {
  if (value.length <= size) return value;
  return `${value.slice(0, size)}…`;
}

export function statusTone(status: QueueStatus | string): "neutral" | "info" | "success" | "warning" | "danger" {
  if (["completed", "resolved"].includes(status)) return "success";
  if (["downloading", "processing", "preparing"].includes(status)) return "info";
  if (["paused", "retrying", "queued"].includes(status)) return "warning";
  if (["failed", "cancelled"].includes(status)) return "danger";
  return "neutral";
}

export function statusLabel(status: QueueStatus | string): string {
  switch (status) {
    case "queued": return "Kuyrukta";
    case "preparing": return "Hazırlanıyor";
    case "downloading": return "İndiriliyor";
    case "processing": return "Dönüştürülüyor";
    case "completed": return "Tamamlandı";
    case "paused": return "Duraklatıldı";
    case "failed": return "Başarısız";
    case "cancelled": return "İptal Edildi";
    default: return status;
  }
}
