#!/bin/bash
# Baut Skeet.app ohne Xcode-Projekt. Aufruf: ios/build.sh <iphoneos|iphonesimulator> <Zielordner> [swiftc-Optionen]
set -euo pipefail
cd "$(dirname "$0")/.."
SDK=$1; APP=$2/Skeet.app; shift 2
T=arm64-apple-ios15.0; [ "$SDK" = iphoneos ] || T=$T-simulator
rm -rf "$APP"; mkdir -p "$APP"
xcrun -sdk "$SDK" swiftc -target "$T" -swift-version 5 -parse-as-library -module-name Skeet -O "$@" ios/main.swift -o "$APP/Skeet"
cp ios/Info.plist "$APP/Info.plist"
plutil -replace CFBundleVersion -string "${GITHUB_RUN_NUMBER:-1}" "$APP/Info.plist"
plutil -replace CFBundleShortVersionString -string "1.${GITHUB_RUN_NUMBER:-1}" "$APP/Info.plist"
sips -z 120 120 icons/512.png --out "$APP/Icon60x60@2x.png" >/dev/null
sips -z 180 180 icons/512.png --out "$APP/Icon60x60@3x.png" >/dev/null
printf 'APPL????' > "$APP/PkgInfo"
