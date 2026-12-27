#!/usr/bin/env bash
# Builds downloads/RaceOrRise.apk. Needs: aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 openjdk.
# Usage: KEYSTORE=/path/release.jks KEYPASS=... ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
OUT=$(mktemp -d)
mkdir -p "$OUT/classes" ../downloads
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" src/com/raceorrise/app/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
aapt package -f -M AndroidManifest.xml -S res -I "$JAR" --min-sdk-version 24 --target-sdk-version 35 -F "$OUT/app.apk"
(cd "$OUT" && aapt add app.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/app.apk" "$OUT/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out ../downloads/RaceOrRise.apk "$OUT/aligned.apk"
rm -f ../downloads/RaceOrRise.apk.idsig
apksigner verify --print-certs ../downloads/RaceOrRise.apk
