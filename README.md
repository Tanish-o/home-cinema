# Home Cinema

A Windows and Mac app for controlling a Marantz CINEMA 50 receiver over your home network.

**[Download for Windows](https://github.com/Tanish-o/home-cinema/releases/latest)** (Windows 10 or 11). Pick the file ending in `.exe`.

1. Open the downloaded file. If Windows shows a warning, choose **More info**, then **Run anyway**.
2. Open Home Cinema while on the same Wi-Fi as the receiver. If Windows asks about network access, choose **Allow**.

The app updates itself on Windows and Mac. It comes with seven presets. New ones you save are shared only between computers on your own home network and are never uploaded.

## Changing the app

Open this project in Claude Code and say what you want changed. `CLAUDE.md` tells Claude how to test it safely and send it. Every change is tested on Windows before it is published.

By hand: Node 24, `npm ci`, `npm run practice` to try it with a pretend receiver, and `npm test`.

Not affiliated with Marantz, Dolby, DTS or Audyssey.
