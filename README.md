# DownloadTube

An Android app to download videos and audio from YouTube, Instagram, TikTok and the 1000+ other sites that [yt-dlp](https://github.com/yt-dlp/yt-dlp) supports. Arabic (RTL) and English, dark mode by default, iPhone-style UI.

## Download

Latest APKs: **[Releases → latest](https://github.com/Aboalhussn/DownloadTube/releases/latest)**

| File | For |
|---|---|
| `DownloadTube-arm64.apk` | Most phones from the last ~7 years |
| `DownloadTube-armv7.apk` | Older 32-bit phones |
| `DownloadTube-universal.apk` | Any phone (bigger file) |
| `DownloadTube-x86_64.apk` | Emulators |

Direct link to the usual one: `https://github.com/Aboalhussn/DownloadTube/releases/latest/download/DownloadTube-arm64.apk`

## What it does

- **Big circle on Home** → opens the download sheet. Links on the clipboard are pasted automatically.
- **Floating bubble** over other apps (needs "Display over other apps"). Tap it while watching YouTube/Instagram/TikTok → the sheet opens with the copied link. Drag it to the X to close it.
- **Share → DownloadTube** from any app also opens the sheet.
- Video (1080p / 720p / 480p / 360p with estimated sizes) or **audio MP3** (320k / 192k / 128k).
- **Download only a part**: pick from/to (minute:second) with a two-handle slider; only that section is downloaded.
- TikTok **without watermark**, playlists (choose items), Instagram stories / private accounts after an optional Instagram sign-in in Settings.
- Background downloads with a progress notification, pause / resume, swipe to cancel or delete.
- Files are saved to the gallery: `Movies/DownloadTube` (video) and `Music/DownloadTube` (audio).
- Built-in player: fullscreen in landscape or portrait (rotate button), speed 0.5x–2x, ±10 s.
- Settings: default quality, audio quality, bubble, auto-paste, dark mode, Arabic/English, **update download engine** (updates yt-dlp when a site changes).

## How it's built

- UI: React + TypeScript + Vite, wrapped with Capacitor 9 (`src/`).
- Native (Java, `android/app/src/main/java/com/aboalhussn/downloadtube/`):
  - `Engine` — yt-dlp + ffmpeg through [youtubedl-android](https://github.com/yausername/youtubedl-android); builds the yt-dlp command (quality, MP3, sections, cookies) and copies results into MediaStore.
  - `DownloadService` — foreground service queue (2 at a time) with notifications.
  - `BubbleService` — the floating overlay bubble.
  - `DownloaderPlugin` — the Capacitor bridge used by the UI (`src/native.ts`).
  - `InstagramLoginActivity` — optional Instagram sign-in that saves session cookies for yt-dlp.
- CI: `.github/workflows/build.yml` builds the APKs on every push to `main` and publishes a release `v1.0.<run>`.

### Run the UI on a computer

```bash
npm install
npm run dev        # the native plugin is mocked in the browser
```

### Build the Android app locally

```bash
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease
```

## Notes

- Not on Google Play: Play does not allow apps that download from YouTube, so the app is installed from the APK.
- Download only what you have the right to. Re-posting other people's videos can break copyright and the platforms' terms.
- The APKs are signed with the key in `android/debug.keystore` so updates install over older versions. It is a shared test key; for a public release, move signing to a private key in GitHub Secrets (`KEYSTORE_FILE`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` are already read by the build).
