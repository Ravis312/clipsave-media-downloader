# ClipSave

A mobile-first, installable web app interface for finding available video, audio, and image formats from supported social links. The UI orders formats highest to lowest based on height/resolution/bitrate and downloads the selected format through a service API.

## Run locally

Serve this directory over HTTP (service workers and clipboard access require localhost or HTTPS), for example:

```sh
python3 -m http.server 8080
```

Open `http://localhost:8080`. Tap Enable auto-detect once to request clipboard permission. If granted, the page checks the clipboard while visible and when you return to it, then automatically looks up a copied supported link. Browser support varies; Paste and the installed app's Share target remain fallbacks. If the static page receives a 404/405/501 from `/api`, it explains that the backend is not connected instead of showing a generic HTTP error. Clipboard reading is controlled by browser permissions and is not available in every browser without a user gesture; the Paste button remains as a fallback. On supported installed browsers, use the system Share menu and choose ClipSave to pass a link directly into the app. A backend service is still required for extraction and file downloads. Host the API on the same origin under `/api`, or update `API_BASE` in `app.js`.

## API contract

`POST /api/extract` with JSON `{ "url": "https://…", "platform": "Instagram|YouTube|X|Facebook|Pinterest" }`

Returns JSON:

```json
{
  "id": "opaque-media-id",
  "title": "Media title",
  "author": "Creator name",
  "duration": "00:34",
  "thumbnailUrl": "https://…",
  "formats": [
    {"id":"fmt-4k","type":"video","label":"4K","height":2160,"codec":"H.264","sizeBytes":52428800},
    {"id":"fmt-1080","type":"video","label":"1080p","height":1080,"codec":"H.264","sizeBytes":22000000},
    {"id":"fmt-mp3","type":"audio","label":"320 kbps","bitrate":320,"sizeBytes":5000000},
    {"id":"fmt-original","type":"image","label":"Original","qualityRank":1,"sizeBytes":1200000}
  ]
}
```

`type` must be `video`, `audio`, or `image`. Provide only formats the source actually makes available. `height`, `resolution`, `bitrate`, and `qualityRank` determine descending display order. Use an opaque short-lived `id`; do not expose source credentials or signed media URLs in the page.

`POST /api/download` with JSON `{ "assetId": "opaque-media-id", "formatId": "fmt-4k" }`

Returns the selected file as a binary response with an appropriate `Content-Type` and `Content-Disposition: attachment; filename="video.mp4"` header. The server should validate URLs and format IDs, enforce size/time limits, and use only authorized platform APIs or sources the user is allowed to download. Do not bypass account access controls, private media, DRM, or platform restrictions. Platform policies and available APIs differ; this frontend does not implement scraping or extraction itself.

## Notes

- The extractor API is intentionally separate: social platforms change access rules and differ in supported media formats.
- Configure CORS if serving the API from another origin, or proxy it through `/api`.
- Automatic clipboard reading depends on browser permission and secure context (HTTPS or localhost); the app cannot silently read clipboard contents in browsers that block it. The system Share menu is available as another direct-link handoff where supported.
- Google Fonts are an optional visual enhancement; system font fallbacks remain available offline.
