# TODO

As of 2026-12-30. The game is complete and playable.

## To do

- [ ] #1 **Choose a licence for the project's own code.** The repository is public, but nobody may use the code now.
      The included Stockfish is under GPL v3, so check what that requires before publishing the game.
- [ ] #2 **Add automated tests.** There are none. Start with special moves (castling, en passant, promotion), undo, the
      clock and the bot's fallback when Stockfish can't start.

## Could be done

- [ ] #3 Put the game online, for example on GitHub Pages. It runs entirely in the browser; only `RULES.md` has to be
      copied into the published folder, because `server.py` delivers it from outside.
- [ ] #4 Continue a game after reloading the page.
- [ ] #5 Save and load games (PGN).
- [ ] #6 Analysis after a game: best moves and mistakes, with the included Stockfish.
- [ ] #7 Play against a friend on another device. This needs a server.
- [ ] #8 Newer Stockfish. The included one is version 10.
- [ ] #9 Test on a real phone: speed and battery use.
