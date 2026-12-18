# ClipSave Media Downloader for Android

This Android Studio project packages the public ClipSave website in an Android WebView app. It opens `https://clipsave-media-downloader.builtcandy64.chatgpt.site/`, accepts social-media links from Android's Share menu so format lookup starts automatically, and saves selected media URLs through Android's download manager.

## Build an APK

Open this folder in Android Studio, wait for Gradle sync, then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**. The installable debug APK will be at:

`app/build/outputs/apk/debug/app-debug.apk`

The included GitHub Actions workflow builds the debug APK whenever files in `android-app/` change and uploads `clipsave-media-downloader-debug-apk` as a workflow artifact.

## Install

Transfer the debug APK to the Android phone, open it, and allow the browser/file manager to install apps from that source when Android asks. The app requires internet access because the comparison page is hosted online.

## Notes

- The RapidAPI key is not included in this project. It remains configured as a secret on the ClipSave website backend.
- Available download types and quality options depend on what the media service returns for a link.
- The included GitHub workflow creates a debug APK for testing. A Play Store release needs a release signing key and a signed app bundle.
