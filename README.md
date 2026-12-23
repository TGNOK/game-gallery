# Game Gallery

[中文说明](README.zh-CN.md)

**Turn the games you have played into a gallery of your own.**

![Me: the cover wall](docs/en/me.jpg)

Your play history is scattered across Steam, PlayStation and Nintendo, but the late nights and the endings you didn't want to reach all belong to the same person. Game Gallery brings them together: what you played, how long you stayed, how you scored it and what you wrote at the time.

There are three pages. **Ahead** is what you are waiting for, **Journey** is the road you are on and the roads behind you, and **Me** is what it all adds up to. Housekeeping lives in a separate edit mode, out of the way.

The app and your data stay on your own Mac or Windows PC. There is no account to create.

The games and covers in these screenshots are made up.

## Ahead: the adventures still to come

![Ahead](docs/en/ahead.jpg)

The first thing you see is what is about to begin.

- **Posters**: up to three games releasing in the next 30 days, each with a countdown. When nothing is close, it picks three you own or planned but haven't started, and changes them every day.
- **Platform of the month**: if one platform leads the posters, it says so: "Looks like a Nintendo month".
- **The year ahead**: a horizontal timeline of every dated game, with a note on which month is busiest.
- **Ready when you are**: games that are already out and only need you to press start.
- **Next year, date to be announced** and **Someday, maybe**: the further away a game is, the smaller its cover.

Use **Add game** to search for anything you want to play. With IGDB connected, release dates update by themselves, delays included.

![The year ahead](docs/en/timeline.jpg)

## Journey: the road you are on, and the roads behind you

![Journey](docs/en/journey.jpg)

**On the road** holds what you are playing now. Pick a game to update its hours, mark that you played today or jot down where you are. It takes a few seconds and you never leave the page.

The **Adventure log** holds everything you have played, year by year. Search it, filter by genre, platform, status or score, and sort by last played, score, hours or first played. Games you scored 90 or higher get a gold frame.

![Adventure log](docs/en/log.jpg)

## A page for every game

![A game's page](docs/en/game.jpg)

Open any game to find the keepsake of that adventure: a large banner, your score, hours and status, whether you earned the platinum, and when you first played.

Below are your review and your play notes. Each note keeps the date and how many hours in you were, so you can look back and see how you got to the end.

## Me: this is what made me

This page is less about how much you played and more about what kind of player you are.

**The cover wall.** Favorites and long playthroughs appear larger. Scatter them, gather them or group them by genre, and hover over a cover to see which game it is.

**Hours and value.** Your lifetime hours and library value grow together along a timeline, then turn into days and nights spent and worlds visited. Values are shown in Chinese yuan.

![Lifetime hours and value](docs/en/worth.jpg)

**Your favorite genre.** Each genre is a planet, and the longer you played, the larger it is. Select one to see your highest-scored game in it.

![Favorite genres](docs/en/genres.jpg)

**What draws you in.** Story, open worlds, shooting, puzzles: one pie chart shows what really pulls you into a game.

**Have you been making time for games?** Each quarter becomes part of a mountain range, with the game you played most marked on the peaks.

![Hours by quarter](docs/en/years.jpg)

**Months, platforms and scores.** See your most dedicated month this year, where your time goes, and whether you score generously or strictly. In the score spread, every star is a game.

![Score spread](docs/en/scores.jpg)

## Edit mode: quiet housekeeping

![Edit mode](docs/en/edit.jpg)

Select the pencil in the top right. If you are looking at a game, it opens that game's editor.

- **To sort**: newly synced games arrive here and only join the gallery once you file them. Games you played but haven't scored wait here too.
- **Conflicts**: duplicates and mismatches are listed, and you decide whether to merge or keep them apart.
- **Missing info**: shows what each game still lacks. Select an item to jump to the field.
- **Bulk edits**: select several games to change status or genre, merge or delete. Undo if you slip.
- **Covers**: change the card cover and the page banner separately, from online results or your own files.
- **Genres and traits**: add and rename your own, and save the filters you use often.
- **Two language settings**: the interface and the game titles are set separately, so an English interface can show Chinese titles.

## Sync and backup

- Play history is read automatically every 30 days. You can also sync at any time and choose which platforms to include.
- Syncing never changes your reviews, your scores or a status you set by hand.
- Hours on different platforms are added together. For each platform, the larger of the recorded and hand-entered hours counts.
- IGDB fills in covers, release dates and genres. Some launch prices come from Steam, and you can enter the rest.
- A backup is made every day and the last 30 are kept. You can also export a single zip, without your platform credentials, and move it between Mac and Windows.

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
