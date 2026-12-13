#!/usr/bin/env bash
# Build signed debug APK. Requires JAVA_HOME (JDK17) and ANDROID_HOME with
# platforms/android-34 + build-tools/34.0.0. No Gradle, no dependencies.
set -euo pipefail
export PATH="$JAVA_HOME/bin:$PATH"
cd "$(dirname "$0")"
BT="$ANDROID_HOME/build-tools/34.0.0"; JAR="$ANDROID_HOME/platforms/android-34/android.jar"
rm -rf build && mkdir -p build/classes build/dex
"$JAVA_HOME/bin/javac" -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find src -name '*.java')
"$BT/d8" --lib "$JAR" --output build/dex $(find build/classes -name '*.class')
"$BT/aapt2" link -o build/unsigned.apk -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 34
cd build/dex && zip -q ../unsigned.apk classes.dex && cd ../..
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk
[ -f build/debug.keystore ] || "$JAVA_HOME/bin/keytool" -genkeypair -keystore build/debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Polyglot Procedural,O=Frozen In Flames,C=US"
"$BT/apksigner" sign --ks build/debug.keystore --ks-pass pass:android --key-pass pass:android --out polyglot-procedural.apk build/aligned.apk
"$BT/apksigner" verify --print-certs polyglot-procedural.apk
"$BT/aapt2" dump badging polyglot-procedural.apk | head -5
ls -lh polyglot-procedural.apk
