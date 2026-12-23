#!/bin/bash
# 在这台 Mac 上生成应用。画廊文件夹搬家后，再运行一次即可。
# Builds the Mac app on this computer. Run it again if you move this folder.
# 想换应用名字：把名字写进 mac/app-name.txt / Custom name: put it in mac/app-name.txt
cd "$(dirname "$0")" || exit 1
HERE="$(pwd)"
TITLE="$(head -1 mac/app-name.txt 2>/dev/null | tr -d '\r/:')"; [ -n "$TITLE" ] || TITLE="Game Gallery"
NAME="$TITLE.app"
ID=com.tgnok.gallery
stop() { echo; echo "$1"; exit 1; }
/usr/bin/xcrun --find clang >/dev/null 2>&1 || { /usr/bin/xcode-select --install; stop "请先在弹出的窗口里安装「命令行开发者工具」，装好后再运行一次。 / Install the Command Line Developer Tools from the dialog, then run this again."; }

echo "正在生成应用… / Building the app…"
TMP="$(mktemp -d)"; APP="$TMP/$NAME"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
/usr/bin/xcrun clang -fobjc-arc -O2 -mmacosx-version-min=11.0 -framework Cocoa -framework WebKit mac/main.m -o "$APP/Contents/MacOS/gallery" || stop "生成失败。 / Build failed."
cp mac/AppIcon.icns "$APP/Contents/Resources/" || stop "找不到图标。 / Icon not found."
P="$APP/Contents/Info.plist"
cat > "$P" <<'X'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>gallery</string>
<key>CFBundleIdentifier</key><string>com.tgnok.gallery</string>
<key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>11.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.games</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
<key>NSDocumentsFolderUsageDescription</key><string>你的游戏数据存在这里。 / Your game data is stored here.</string>
<key>NSDesktopFolderUsageDescription</key><string>你的游戏数据存在这里。 / Your game data is stored here.</string>
<key>NSDownloadsFolderUsageDescription</key><string>你的游戏数据存在这里。 / Your game data is stored here.</string>
</dict></plist>
X
/usr/bin/plutil -insert CFBundleName -string "$TITLE" "$P" && /usr/bin/plutil -insert CFBundleDisplayName -string "$TITLE" "$P" && /usr/bin/plutil -insert GalleryFolder -string "$HERE" "$P" || stop "生成失败。 / Build failed."
/usr/bin/codesign --force --sign - "$APP" || stop "签名失败。 / Signing failed."

DEST=/Applications; [ -w "$DEST" ] || { DEST="$HOME/Applications"; mkdir -p "$DEST"; }
OLD="$DEST/$NAME"
# 换掉以前装的（包括改名前的「游戏画廊」），只动自己的应用
for X in "$OLD" "$DEST/游戏画廊.app"; do
    [ -e "$X" ] || continue
    if [ "$(/usr/bin/defaults read "$X/Contents/Info" CFBundleIdentifier 2>/dev/null)" != "$ID" ]; then
        [ "$X" = "$OLD" ] && stop "「应用程序」里已有另一个同名应用，没有动它。 / Another app with this name exists and was left alone."
        continue
    fi
    /usr/bin/osascript -e "tell application id \"$ID\" to quit" >/dev/null 2>&1; sleep 1
    rm -rf "$X" || stop "没能替换旧的应用，请先退出它再试。 / Could not replace the old app. Quit it and try again."
done
/usr/bin/ditto "$APP" "$OLD" || stop "没能放进「应用程序」。 / Could not copy to Applications."
rm -rf "$TMP"
/usr/bin/defaults delete "$ID" folder >/dev/null 2>&1
echo "完成 / Done: $OLD"
/usr/bin/open "$OLD"
echo "这个窗口可以关掉了。 / You can close this window."
