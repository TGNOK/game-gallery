# Game Gallery

[中文说明](README.zh-CN.md)

**Turn the games you have played into a gallery of your own.**

Your play history is scattered across Steam, PlayStation and Nintendo, and none of them shows the whole picture. Game Gallery reads them into one record: what you finished, where you earned a platinum, how long you spent, how you scored it and what you thought at the time.

It is meant to feel like an album rather than a spreadsheet. Day to day you see large posters, a wall of covers and a timeline. When something needs sorting, there is a separate edit mode.

The app and your data stay on your own Mac or Windows PC. There is no account to create, no ads and no tracking.

![Ahead: upcoming games](docs/ahead.jpg)

| Journey | Me | Edit mode |
|---|---|---|
| ![Journey](docs/journey.jpg) | ![Me](docs/me.jpg) | ![Edit mode](docs/edit.jpg) |

The games and covers in these screenshots are made up.

## Three pages

**Ahead: the games you are waiting for**
- Large posters for what is coming next, each with a countdown.
- A one-year timeline that shows which months are busiest.
- Release dates follow IGDB, so delays show up too.

**Journey: what you are playing and what you have played**
- Current games come first, with quick notes on where you are and how long you have played.
- The adventure log holds everything you have played. Search it, sort by score, hours or date, and filter by genre or platform.
- Every game has its own page with your score, review, hours per platform, trophies and notes.

**Me: what all those years add up to**
- A wall of covers where favorites and long playthroughs appear larger.
- Lifetime hours, platinum count and an estimated library value at launch prices, growing along a timeline.
- Your most played genres, the traits that draw you in, monthly history, platforms and score spread.

## Edit mode

All the housekeeping happens here, away from the display pages.

- Newly imported games wait in **To sort** and only appear in the gallery once you have filed them.
- Sort, multi-select and bulk edit as in a table, with keyboard shortcuts and undo.
- Likely duplicates and mismatches are flagged, and you decide whether to merge them.
- Each game shows what information is missing. Click an item to jump to the field.
- Change the card cover and the page banner separately, from online results or your own files.
- Define your own genres and traits, and save the filters you use often.

## Sync and backup

- Play history is read automatically every 30 days. You can also sync at any time and choose which platforms to include.
- Syncing never changes your reviews, your scores or a status you set by hand.
- Hours on different platforms are added together. For each platform, the larger of the recorded and hand-entered hours counts.
- IGDB fills in covers, release dates and genres. Some launch prices come from Steam, and you can enter the rest. Values are shown in Chinese yuan.
- A backup is made every day and the last 30 are kept. You can also export a single zip and move it between Mac and Windows.

## Languages

The interface is available in English and Chinese. Game titles have their own setting, so you can use an English interface with Chinese titles.

## Requirements

- macOS 11 or later, or Windows 10 or 11
- Python 3.9 or later. No packages to install.
- On a Mac, Xcode Command Line Tools for building the app. The installer prompts you if they are missing.

## Install on a Mac

```bash
git clone https://github.com/TGNOK/game-gallery.git
cd game-gallery
bash Install.command
```

This builds a small native app on your Mac and puts it in Applications. The app is a window onto this folder, so keep the folder. If you move it, run the installer again.

To use your browser instead, run `bash Start.command` and open http://127.0.0.1:8765.

If you downloaded a zip, macOS may block double-clicking the `.command` files. Running them with `bash` in Terminal, as above, works.

## Install on Windows

1. Choose **Code → Download ZIP** above and extract it to a folder you will keep.
2. Double-click `Install.bat`. If Python is missing, it offers to install the official version.
3. Open **Game Gallery** from the desktop or the Start menu.

The gallery opens in its own window, using Microsoft Edge with a separate profile. Closing the window also stops the server. If you move the folder, run `Install.bat` again.

If Windows shows a SmartScreen warning, it is because the file came from the internet and is not signed. Choose More info → Run anyway if you trust it. To use your default browser instead, run `Start.bat`.

To uninstall, delete the two shortcuts, the folder, and `%LOCALAPPDATA%\GameGallery`. The folder holds your data, so export a backup first if you want to keep it.

## Connect your platforms

Open Edit mode → Sync & language. Everything is optional; you can also add games by hand.

| Platform | What you need |
|---|---|
| Steam | A [Web API key](https://steamcommunity.com/dev/apikey) and your 17-digit Steam ID. Game details must be public. |
| PlayStation | An NPSSO token from your signed-in Sony account |
| Nintendo | Sign in from the settings page and paste back the link |
| IGDB (covers, dates) | A Client ID and Secret from the [Twitch developer console](https://dev.twitch.tv/console/apps) |

PlayStation and Nintendo have no official API for this. The app uses the same endpoints as their mobile apps, which can change or stop working at any time. Use them at your own discretion.

## Your data

- Everything is in `data/`. Credentials are in `data/credentials.json`, readable only by your user account on a Mac. On Windows it has the same permissions as the folder it is in, so keep that inside your user folder.
- `data/` and `backups/` are ignored by Git. Never commit or share them.
- The server listens on `127.0.0.1` only and has no login. Do not expose it to the internet.

## Development

`server.py` is the whole backend and uses only the standard library. `static/` is plain HTML, CSS and JavaScript with no build step. `mac/main.m` is the Mac window and `windows/launch.pyw` opens the Windows one.

- The interface is written in Chinese; `static/i18n.js` translates it. To add a language, add a table there.
- `GALLERY_PORT=9000 python3 server.py` runs a second copy on another port.
- `python3 tests/smoke.py` checks the backend. GitHub runs it on Windows and macOS after every push.
- To name your Mac app something else, put the name in `mac/app-name.txt` and run the installer again.

## License

[MIT](LICENSE). Not affiliated with Valve, Sony, Nintendo, Microsoft, Twitch or IGDB. Game names and covers belong to their owners.
