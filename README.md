# 3-D Chess

A chess game in the browser with a 3D board and medieval combat: when a piece is captured, the attacker fights for the square. Play against a bot or against a friend on the same device.

## Features

- **Full chess rules**, including castling, en passant, promotion and automatic draws. The rules are also readable in the game.
- **14 capture animations**: one for each attacking piece, plus 8 special duels such as knight against knight or queen against queen. *Combat Showcase* previews them all.
- **Four bot levels**: Easy (about 300 Elo), Normal (about 1200), Hard (about 1950) and Ultra Hard (2650+). The ratings are estimates.
- **Two players on one device**, with a camera that turns to the player whose move it is.
- **Chess clock**: unlimited, 5 minutes, or 10 minutes plus 5 seconds per move.
- Undo, move history, captured material, camera presets, animation speed and recorded sound effects.

## Run it

You need Python 3 and a current browser with WebGL. There is nothing to install or build.

```bash
git clone https://github.com/47y27gc8w8-ops/3-d-chess.git
cd 3-d-chess
python3 agy/server.py
```

Then open <http://localhost:8765>. Stop the server with `Ctrl+C`.

| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `HOST` | `0.0.0.0` | Address to listen on. The default lets other devices on your network open the game. |
| `PORT` | `8765` | Port to listen on |

To make it reachable from your own computer only:

```bash
HOST=127.0.0.1 python3 agy/server.py
```

## Controls

| Action | Mouse | Touch |
| :--- | :--- | :--- |
| Select and move a piece | Click the piece, then the target square | Tap the piece, then the target square |
| Turn the camera | Drag | Drag |
| Zoom | Scroll | Pinch |

## Code

The game runs entirely in the browser; the server only delivers files. It is plain JavaScript modules, without a framework.

| Path | Content |
| :--- | :--- |
| `agy/server.py` | Small web server (Python standard library only) |
| `agy/RULES.md` | The chess rules shown in the game |
| `agy/public/js/main.js` | Game flow, menus, clocks |
| `agy/public/js/board3d.js` | 3D scene, board, camera |
| `agy/public/js/pieces.js`, `weapons.js` | 3D models, built in code |
| `agy/public/js/animations.js` | Moves, captures and duels |
| `agy/public/js/bot.js` | Bot levels; falls back to a simple built-in search if Stockfish cannot start |
| `agy/public/js/audio.js`, `agy/public/audio/` | Sound effects |
| `agy/public/vendor/` | Included libraries |

There are no automated tests yet.

## Licences

The included libraries keep their own licences. Versions, licence texts and source links are in [`agy/public/vendor/README.md`](agy/public/vendor/README.md).

- [three.js](https://threejs.org) r170 and its OrbitControls (MIT): 3D graphics
- [chess.js](https://github.com/jhlywa/chess.js) 1.0.0 by Jeff Hlywa (BSD 2-Clause): chess rules
- [stockfish.js](https://github.com/lichess-org/stockfish.js) 10.0.2 (GPL v3): the bot

The project's own code has no licence, so all rights to it are reserved.
