# Sporty für Android

Native Kotlin-Oberfläche mit Java-Suchlogik. Der Einstieg bietet einen lokal
durchsuchbaren Sportarten-Katalog und einen Link zur Sporty-Web-App.

Öffne diesen Ordner in Android Studio oder baue mit JDK 17 und Android SDK 36:

```sh
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug
```

Die Debug-APK liegt unter `app/build/outputs/apk/debug/app-debug.apk`. GitHub
Actions stellt sie nach einem erfolgreichen Android-Build als Artefakt bereit.
