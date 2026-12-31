<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/atris-tube-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="public/atris-tube-logo-light.svg" />
    <img alt="AtrisTube logosu" src="public/atris-tube-logo-dark.svg" width="128" />
  </picture>
</p>

<h1 align="center">AtrisTube</h1>

<p align="center">
  Tauri 2, React 19 ve Rust ile geliştirilmiş hızlı, düşük RAM tüketimli YouTube &amp; medya arama, oynatma listesi gezgini ve eşzamanlı indirme yöneticisi.
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Türkçe</strong> · <a href="https://atrishub.com">AtrisHub</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="GPL-3.0 Lisansı" src="https://img.shields.io/badge/license-GPL--3.0-dc2626.svg" /></a>
  <a href="https://github.com/merteren97/AtrisTube/releases/latest"><img alt="Son Sürüm" src="https://img.shields.io/github/v/release/merteren97/AtrisTube?color=e11d48&label=sürüm" /></a>
  <a href="https://github.com/merteren97/AtrisTube/actions/workflows/ci.yml"><img alt="CI Durumu" src="https://github.com/merteren97/AtrisTube/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://atrishub.com"><img alt="AtrisHub Ekosistemi" src="https://img.shields.io/badge/Atris_Ekosistemi-atrishub.com-ef233c.svg" /></a>
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0f172a" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-2021-000000?logo=rust&logoColor=white" />
</p>

---

## Özellikler

- **YouTube Arama & Akıllı Öneriler** — Anlık arama önerileri ve doğrudan video/oynatma listesi URL algılama.
- **Oynatma Listesi Gezgini** — Oynatma listelerini önizleyin, istediğiniz videoları seçin ve toplu olarak kuyruğa aktarın.
- **Eşzamanlı İndirme Kuyruğu** — Rust tabanlı paralel kuyruk yöneticisi; duraklat, devam ettir, iptal et, yeniden dene ve akıcı gerçek zamanlı ilerleme takibi.
- **Esnek Format & Meta Veri Desteği** — **MP4**, **MP3**, **M4A**, **FLAC** veya **Opus** çıktısı; isteğe bağlı ID3 etiketi ve yüksek çözünürlüklü albüm kapağı gömme.
- **Özel Çerçevesiz Masaüstü Arayüzü** — Uygulamaya özel başlık çubuğu, düşük bellek kullanımı ve **Obsidian Crimson** Koyu/Açık tema desteği.
- **Dahili Motor & İmzalı Otomatik Güncelleme** — Ayarlar'dan tek tıkla `yt-dlp` kurulumu/güncellemesi ve GitHub Releases üzerinden imzalı **Tauri 2** otomatik uygulama güncellemesi.

## Atris Ekosistemi

AtrisTube, **Atris** masaüstü uygulama ekosisteminin bir parçasıdır. Diğer Atris uygulamalarını, sürümleri ve yenilikleri **[atrishub.com](https://atrishub.com)** adresinden keşfedebilirsiniz.

## Kurulum

### Hazır Kurulum Dosyası (Önerilen)

En güncel Windows kurulum dosyasını (`-setup.exe` veya `.msi`) [GitHub Releases](https://github.com/merteren97/AtrisTube/releases/latest) sayfasından indirin.

- İlk açılışta **Ayarlar & Motor** ekranından `yt-dlp` motorunu tek tıkla indirebilirsiniz.
- Video/ses birleştirme, ses dönüştürme ve kapak/meta veri gömme için **`ffmpeg`** aracının sistem `PATH` değişkeninde kurulu olması gerekir.
- Yeni sürümler yayınlandığında uygulama içinden imzalı olarak otomatik indirilir ve kurulur.

### Kaynak Koddan Derleme

#### Gereksinimler

- [Node.js](https://nodejs.org/) 20+ ve npm 10+
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- **Windows:** [Microsoft Edge WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (Windows 10/11'de hazır gelir) ve Visual Studio C++ Build Tools
- Sistem `PATH`'inde kurulu **`ffmpeg`**

#### Adımlar

```bash
git clone https://github.com/merteren97/AtrisTube.git
cd AtrisTube
npm ci

# Geliştirme modunda çalıştır
npm run tauri:dev

# Üretim (release) kurulum paketi derle
npm run tauri:build
```

Doğrulama komutları:

```bash
npm run typecheck
npm run build
cd src-tauri && cargo test --lib && cargo check --bins
```

## Mimari

| Katman | Teknoloji | Sorumluluk |
| --- | --- | --- |
| **Arayüz (Frontend)** | React 19, Vite 7, Tailwind CSS v4, TypeScript, Radix UI | Arama, oynatma listesi, kuyruk ve kitaplık ekranları, özel başlık çubuğu, Koyu/Açık tema |
| **Masaüstü Kabuğu** | Tauri 2 (`@tauri-apps/api`, `tauri-plugin-dialog`, `tauri-plugin-updater`) | Çerçevesiz pencere yönetimi, IPC komutları, klasör seçici, imzalı otomatik güncelleme |
| **Arka Plan (Backend)** | Rust 2021, `tokio`, `reqwest`, `serde` | Atomik kuyruk zamanlayıcı, throttled ilerleme akışı, `yt-dlp` & `ffmpeg` yönetimi, yerel JSON kalıcılığı |

## Sürüm Yayınlama & Otomatik Güncelleme İmzalama

[`.github/workflows/release.yml`](.github/workflows/release.yml) dosyası, `v*` etiketi (ör. `v1.0.0`) gönderildiğinde Windows kurulum paketlerini (`.exe` / `.msi`), `.sig` imza dosyalarını ve otomatik güncelleme manifestini (`latest.json`) otomatik oluşturup GitHub Releases'a yükler.

Gerekli GitHub Repository Secret'ları (**Settings → Secrets and variables → Actions**):
- `TAURI_SIGNING_PRIVATE_KEY`: `npx tauri signer generate` ile üretilen özel anahtar içeriği
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: Özel anahtar şifreliyse parolası
- `TAURI_SIGNING_PUBLIC_KEY`: Üretilen genel anahtar (CI sırasında `src-tauri/tauri.conf.json` içine enjekte edilir)

## Katkıda Bulunma

Katkılarınızı memnuniyetle karşılıyoruz! Pull request açmadan önce [CONTRIBUTING.md](CONTRIBUTING.md) ve [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) dosyalarını inceleyebilirsiniz.

- Hata bildirimi için [GitHub Issues](https://github.com/merteren97/AtrisTube/issues/new?template=bug_report.yml)
- Özellik önerisi için [Feature Request](https://github.com/merteren97/AtrisTube/issues/new?template=feature_request.yml)
- Güvenlik açıkları için [SECURITY.md](SECURITY.md)

## Sorumluluk Reddi

AtrisTube yalnızca **kişisel, eğitsel ve yetkili kullanım** için geliştirilmiştir. Kullanıcılar, bulundukları ülkedeki telif hakkı yasalarına ve YouTube Hizmet Şartları'na uymaktan kendileri sorumludur. Bu proje YouTube veya Google ile bağlantılı değildir.

## Lisans

[GNU Genel Kamu Lisansı v3.0 (GPL-3.0)](LICENSE) altında yayınlanmıştır © 2026 Mert Eren ([`@merteren97`](https://github.com/merteren97)) · [atrishub.com](https://atrishub.com)
