#!/bin/bash
# Builds and signs download/last-rampart.apk. Needs: ANDROID_HOME (platform android-35, build-tools 35.0.0), KEYSTORE and KEYPASS.
# The signing key is NOT in this repository: the owner keeps it. Without it, installed apps cannot be updated.
set -e; cd "$(dirname "$0")"; B=$ANDROID_HOME/build-tools/35.0.0; J=$ANDROID_HOME/platforms/android-35/android.jar; O=../build/apk; rm -rf $O; mkdir -p $O/assets $O/classes ../download
cp ../live/index.html ../live/version.json $O/assets/
$B/aapt2 compile --dir res -o $O/res.zip
$B/aapt2 link -o $O/a.apk -I $J --manifest AndroidManifest.xml -A $O/assets $O/res.zip
javac -nowarn --release 11 -cp $J -d $O/classes src/io/github/peeves2020/lastrampart/*.java
$B/d8 --release --min-api 24 --lib $J --output $O $(find $O/classes -name '*.class')
(cd $O && zip -q a.apk classes.dex); $B/zipalign -f 4 $O/a.apk $O/b.apk
$B/apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out ../download/last-rampart.apk $O/b.apk
$B/apksigner verify --print-certs ../download/last-rampart.apk | head -3; ls -l ../download/last-rampart.apk
