# Game Gallery

[English](README.md)

一个私人的游戏画廊：玩过的、正在玩的、还在等的，都放在这里。它在你自己的 Mac 或 Windows 电脑上运行，从 Steam、PlayStation、Nintendo 读取游玩记录，数据保存在普通的 JSON 文件里。

![远方：即将发售的游戏](docs/ahead.jpg)

| 旅途 | 我 | 编辑模式 |
|---|---|---|
| ![旅途](docs/journey.jpg) | ![我](docs/me.jpg) | ![编辑模式](docs/edit.jpg) |

截图里的游戏和封面都是虚构的。

## 有什么

- **远方**：未来一年的发售时间轴，日期跟随 IGDB 更新。
- **旅途**：正在玩的游戏，以及可以搜索的冒险日志。
- **我**：封面墙、生涯时长和价值、喜欢的类型、每月记录、评分分布。
- **编辑模式**：独立的整理界面，可以批量修改、合并重复、更换封面、保存筛选。
- 界面有中文和英文，游戏名用哪种语言单独设置。
- 一个 zip 完成备份和恢复，不含平台凭证。

## 需要

- macOS 11 或更新，或者 Windows 10、11
- Python 3.9 或更新，不用安装其他包
- Mac 上生成应用时需要 Xcode 命令行工具，缺少时会提示安装

## 在 Mac 上安装

```bash
git clone https://github.com/TGNOK/game-gallery.git
cd game-gallery
bash Install.command
```

它会在你的 Mac 上生成一个小应用，放进「应用程序」。应用只是窗口，程序和数据仍在这个文件夹里，所以文件夹要留着；搬家后再运行一次安装。

想用浏览器打开：运行 `bash Start.command`，然后访问 http://127.0.0.1:8765 。

如果是下载的 zip，macOS 可能不让双击 `.command` 文件，按上面的方法在终端里用 `bash` 运行即可。

## 在 Windows 上安装

1. 点上面的 **Code → Download ZIP**，解压到一个会一直保留的文件夹。
2. 双击 `Install.bat`。电脑上没有 Python 时，它会问你要不要安装官方版本。
3. 从桌面或开始菜单打开 **Game Gallery**。

画廊会在独立窗口里打开，用的是 Microsoft Edge 和单独的资料夹，不影响你平时的浏览器。关掉窗口，后台也会结束。文件夹搬家后，再运行一次 `Install.bat`。

如果出现 SmartScreen 提示，是因为文件来自网络且没有签名。信任它的话，点「更多信息 → 仍要运行」。想用默认浏览器打开，就运行 `Start.bat`。

卸载时，删除两个快捷方式、这个文件夹，以及 `%LOCALAPPDATA%\GameGallery`。数据就在这个文件夹里，想保留的话先导出备份。

## 连接平台

打开「编辑模式 → 同步与语言」。都是可选的，也可以手动添加游戏。

| 平台 | 需要什么 |
|---|---|
| Steam | [Web API Key](https://steamcommunity.com/dev/apikey) 和 17 位 Steam ID，游戏详情要设为公开 |
| PlayStation | 登录 Sony 账号后获取的 NPSSO |
| Nintendo | 在设置页登录，再把链接贴回来 |
| IGDB（封面、日期） | [Twitch 开发者后台](https://dev.twitch.tv/console/apps)的 Client ID 和 Secret |

PlayStation 和 Nintendo 没有提供官方接口，这里用的是它们手机应用的接口，随时可能变化或失效，请自行决定是否使用。

## 你的数据

- 全部在 `data/` 里。凭证在 `data/credentials.json`，在 Mac 上只有你的账户能读；在 Windows 上权限和所在文件夹相同，所以请放在自己的用户文件夹里。
- Git 会忽略 `data/` 和 `backups/`，不要提交或分享它们。
- 后台只在 `127.0.0.1` 上运行，没有登录密码，不要放到公网。

## 开发

后台只有一个 `server.py`，只用标准库。`static/` 是普通的 HTML、CSS、JavaScript，不需要构建。`mac/main.m` 是 Mac 窗口，`windows/launch.pyw` 负责打开 Windows 窗口。

- 界面原文是中文，`static/i18n.js` 负责翻译。想加一种语言，在里面加一张表。
- `GALLERY_PORT=9000 python3 server.py` 可以在另一个端口再开一份。
- `python3 tests/smoke.py` 检查后台。每次更新后，GitHub 会在 Windows 和 macOS 上各跑一遍。
- 想换 Mac 应用的名字，把名字写进 `mac/app-name.txt`，再安装一次。

## 许可

[MIT](LICENSE)。与 Valve、Sony、Nintendo、Microsoft、Twitch、IGDB 无关。游戏名和封面归各自的权利人所有。
