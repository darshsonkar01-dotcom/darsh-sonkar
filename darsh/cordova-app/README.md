# Cordova wrapper for PixelChat RPG

This folder contains a minimal Cordova scaffold that wraps the web app into an Android APK.

Prerequisites:
- Node.js and npm
- Java JDK 11+
- Android SDK (with `sdkmanager`, `adb`) and Android platform tools
- `cordova` CLI (install globally: `npm install -g cordova`)

Quick build steps (run from a Windows PowerShell):

```powershell
cd cordova-app
cordova platform add android
cordova build android --release
```

After a successful build the unsigned APK is at:

`cordova-app\platforms\android\app\build\outputs\apk\release\app-release-unsigned.apk`

To sign and align the APK (recommended):

```powershell
# Create a keystore (if you don't have one)
keytool -genkey -v -keystore my-release-key.jks -alias myalias -keyalg RSA -keysize 2048 -validity 10000

# Sign with apksigner (Android SDK build-tools)
apksigner sign --ks my-release-key.jks --out app-release-signed.apk app-release-unsigned.apk

# Or use jarsigner + zipalign (older toolchain):
jarsigner -verbose -sigalg SHA1withRSA -digestalg SHA1 -keystore my-release-key.jks app-release-unsigned.apk myalias
"C:\\Android\\sdk\\build-tools\\<version>\\zipalign.exe" -v 4 app-release-unsigned.apk app-release-aligned.apk
```

Notes:
- If your app uses online features (Firebase), update configuration in the app to include the Firebase config.
- For debugging, run `cordova run android` with a device/emulator connected.

If you want, I can:
- Replace the trimmed JS/CSS with full original files instead of short copies
- Scaffold a Capacitor project instead of Cordova
- Attempt a build here if you install Android SDK on this machine

