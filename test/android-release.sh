#!/bin/bash
# Startet die signierte APK mit der echten Seite: einmal mit Netz, einmal ohne.
set -e; mkdir -p shots; P=io.github.speedpeed.skeet
adb install Skeet.apk
look() { for i in $(seq 1 20); do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || true; if adb shell cat /sdcard/u.xml | grep -q 'Touren'; then echo "ok     $1"; sleep 4; adb exec-out screencap -p > "shots/$2.png"; return; fi; sleep 2; done; adb exec-out screencap -p > "shots/$2.png"; echo "FEHLER $1"; exit 1; }
adb shell am start -n $P/.MainActivity; look 'Signierte App zeigt Skeet' 1-netz
sleep 20 # Offline-Speicher füllen
adb shell am force-stop $P; adb shell svc wifi disable; adb shell svc data disable; sleep 3
adb shell am start -n $P/.MainActivity; look 'Start ohne Netz' 2-ohne-netz
