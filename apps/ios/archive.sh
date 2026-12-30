#!/bin/bash
# Builds the app as it goes to the App Store, up to where Apple's keys are needed: archive.sh <archive> <version> <build>
# It isn't signed with a certificate. Doing that here makes a new development certificate on every CI machine, until
# Apple's limit is reached. The export after it signs with the distribution certificate Apple keeps (testflight.yml).
set -euo pipefail
archive=$1 version=$2 build=$3
cd "$(dirname "$0")"
xcodebuild archive -project CamicCare.xcodeproj -scheme CamicCare -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$archive" CODE_SIGNING_ALLOWED=NO MARKETING_VERSION="$version" CURRENT_PROJECT_VERSION="$build" |
  grep -E 'error:|warning:|ARCHIVE'
app="$archive/Products/Applications/CamicCare.app"
codesign --force --sign - --generate-entitlement-der "$app"
# These can't be put right once Apple has the build.
is() { test "$(plutil -extract "$1" raw "$app/Info.plist")" = "$2" || { echo "$1 isn't $2"; exit 1; }; }
is CFBundleIdentifier app.camic.care
is CFBundleShortVersionString "$version"
is CFBundleVersion "$build"
is APIURL https://api.camic.app
