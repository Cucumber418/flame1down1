#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [[ -z "$sdk" ]]; then
  echo "Set ANDROID_HOME to the Android SDK directory." >&2
  exit 1
fi
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
javac=${JAVA_HOME:+$JAVA_HOME/bin/}javac
if [[ ! -x "$tools/aapt2" || ! -f "$platform" ]] || ! command -v "$javac" >/dev/null; then
  echo "Install Android SDK Platform 35, Build Tools 35.0.0 and a JDK." >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/res/drawable-nodpi" "$work/generated" "$work/classes" "$work/dex" dist
cp -R res/. "$work/res/"
cp ../desktop/build/icon.png "$work/res/drawable-nodpi/game_icon.png"
python3 configure.py "$work/res"
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --java "$work/generated" \
  -o "$work/base.apk" "$work/resources.zip"
"$javac" -encoding UTF-8 --release 8 -classpath "$platform" -d "$work/classes" \
  "$work/generated/com/flame1down/android/R.java" src/com/flame1down/android/GameActivity.java
(
  cd "$work/classes"
  zip -q -r "$work/classes.jar" com
)
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/classes.jar"
(
  cd "$work/dex"
  zip -q -0 "$work/base.apk" classes.dex
)
"$tools/zipalign" -f -p 4 "$work/base.apk" dist/Flame1Down-Android-unsigned.apk
