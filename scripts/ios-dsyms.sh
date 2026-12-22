#!/bin/bash
# Adds the debug symbols of React Native's prebuilt frameworks to an iOS archive.
#
# React, ReactNativeDependencies and hermesvm arrive from Maven already compiled, and pod install
# leaves their dSYMs behind, so App Store Connect warns "Upload Symbols Failed" and crash reports
# show bare addresses inside them. The matching dSYMs are published next to each framework; this
# puts the device ones where Xcode collects dSYMs for the archive, never inside the app itself.
# (RCT_SYMBOLICATE_PREBUILT_FRAMEWORKS would embed React's in the app, and it skips Hermes.)
#
# Runs as a build phase of the app target (plugins/withPrebuiltDsyms.js). Only archiving a device
# build does anything. Missing symbols never fail the build: they only cost crash report detail.
set -uo pipefail

[ "${ACTION:-}" = "install" ] && [ "${PLATFORM_NAME:-}" = "iphoneos" ] || exit 0
[ "${CONFIGURATION:-}" = "Debug" ] && exit 0

MAVEN="https://repo1.maven.org/maven2/com/facebook"
LOCK="$SRCROOT/Podfile.lock"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# The installed version of a pod, from Podfile.lock; empty when it isn't used.
pod_version() { sed -nE "s/^  - \"?$1 \(([^)]+)\)\"?:?$/\1/p" "$LOCK" | head -n 1; }

# add <framework> <device slice in the tarball> <url>
add() {
  local name="$1.framework.dSYM" dir="$TMP/$1"
  mkdir -p "$dir"
  if curl -fsSL --retry 3 --connect-timeout 20 --max-time 600 -o "$dir.tgz" "$3" &&
    tar -xzf "$dir.tgz" -C "$dir" && [ -d "$dir/$2/$name" ]; then
    rm -rf "${DWARF_DSYM_FOLDER_PATH:?}/$name"
    mkdir -p "$DWARF_DSYM_FOLDER_PATH" && cp -R "$dir/$2/$name" "$DWARF_DSYM_FOLDER_PATH/" &&
      echo "Added $name" && return
  fi
  echo "warning: no debug symbols for $1 ($3)"
}

RN=$(pod_version React-Core-prebuilt)
DEPS=$(pod_version ReactNativeDependencies)
HERMES=$(pod_version hermes-engine)
ARTIFACTS="$MAVEN/react/react-native-artifacts"

[ -n "$RN" ] && add React ios-arm64 \
  "$ARTIFACTS/$RN/react-native-artifacts-$RN-reactnative-core-dSYM-release.tar.gz" &
[ -n "$DEPS" ] && add ReactNativeDependencies ios-arm64 \
  "$ARTIFACTS/$DEPS/react-native-artifacts-$DEPS-reactnative-dependencies-dSYM-release.tar.gz" &
[ -n "$HERMES" ] && add hermesvm iphoneos \
  "$MAVEN/hermes/hermes-ios/$HERMES/hermes-ios-$HERMES-hermes-framework-dSYM-release.tar.gz" &
wait
exit 0
