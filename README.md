# Game Gallery

[中文说明](README.zh-CN.md)

A private gallery for the games you have played, are playing and are waiting for. It runs on your own Mac or Windows PC, reads your play history from Steam, PlayStation and Nintendo, and keeps everything in plain JSON files.

![Ahead: upcoming games](docs/ahead.jpg)

| Journey | Me | Edit mode |
|---|---|---|
| ![Journey](docs/journey.jpg) | ![Me](docs/me.jpg) | ![Edit mode](docs/edit.jpg) |

The games and covers in these screenshots are made up.

## What it does

- **Ahead**: upcoming games on a one-year timeline. Release dates update from IGDB.
- **Journey**: what you are playing now, plus a searchable log of everything you have finished.
- **Me**: a wall of your covers, lifetime hours and value, favorite genres, monthly history and scores.
- **Edit mode**: a separate workspace for sorting, bulk edits, merging duplicates, custom covers and saved filters.
- Interface in English or Chinese. Game titles have their own language setting.
- Full backup and restore as a single zip, without your platform credentials.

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
