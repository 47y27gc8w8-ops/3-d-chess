# Official Rules of Chess (FIDE Laws of Chess)

> **Source Reference:** [FIDE Laws of Chess — Handbook Section E.01](https://handbook.fide.com/chapter/E012023) (Taking effect from 1 January 2023, International Chess Federation / FIDE).  
> **Note on 3-D Chess:** This game implements the official FIDE Laws of Chess on a standard 8×8 board rendered in interactive 3D with cinematic piece capture animations. Every legal move, special move, check, checkmate, and draw condition follows official FIDE regulations.

---

## Article 1 — Nature and Objectives of the Game

1. **Alternating Turns:** Chess is played between two opponents who move their pieces alternately on an 8×8 square board called a *chessboard*. The player with the **White** pieces makes the first move.
2. **Objective:** The objective of each player is to place the opponent's king *under attack* in such a way that the opponent has **no legal move** to escape the attack.
3. **Check & Checkmate:**
   - A king is **in check** if it is attacked by one or more of the opponent's pieces (even if those attacking pieces are themselves constrained from moving because they would expose their own king to check).
   - No piece may be moved that will either expose the king of the same color to check or leave that king in check.
   - A player who achieves an inescapable attack on the opponent's king has **checkmated** the opponent and **wins the game**.

---

## Article 2 — Initial Position of the Pieces

1. **The Board:** The chessboard consists of an **8×8 grid of 64 equal squares**, alternately light (the "white" squares) and dark (the "black" squares). It is placed between the players so that the **near corner square to the right of each player is a light square** (`h1` for White, `a8` for Black).
2. **Files and Ranks:**
   - The 8 vertical columns are called **files**, labeled **`a` through `h`** from White's left to right.
   - The 8 horizontal rows are called **ranks**, numbered **`1` through `8`** from White's side to Black's side.
3. **Starting Armies:** Each player starts with **16 pieces**: 1 King, 1 Queen, 2 Rooks, 2 Bishops, 2 Knights, and 8 Pawns.
   - **Rank 1 (White back rank):** `a1` Rook, `b1` Knight, `c1` Bishop, `d1` Queen, `e1` King, `f1` Bishop, `g1` Knight, `h1` Rook.
   - **Rank 2:** White's 8 Pawns (`a2`–`h2`).
   - **Rank 7:** Black's 8 Pawns (`a7`–`h7`).
   - **Rank 8 (Black back rank):** `a8` Rook, `b8` Knight, `c8` Bishop, `d8` Queen, `e8` King, `f8` Bishop, `g8` Knight, `h8` Rook.
   - **Queen Rule:** Each Queen starts on a square matching her own color (White Queen on light `d1`, Black Queen on dark `d8`).

---

## Article 3 — The Moves of the Pieces

### General Rules
- No piece may move to a square already occupied by a piece of the **same color**.
- If a piece moves to a square occupied by an **opponent's piece**, that enemy piece is **captured** and removed from the chessboard as part of the same move.
- Except for the **Knight** (and the Rook during Castling), pieces cannot leap over any intervening pieces.

### Individual Pieces

| Piece | Movement Pattern | Medieval Combat Signature in This 3D Game |
| :--- | :--- | :--- |
| **King (K)** | Moves **one square** in any direction (horizontally, vertically, or diagonally) to any square not attacked by an opponent's piece. Can also **castle**. | *Sovereign Claymore Cleave* — Unsheathes a towering two-handed claymore for a crushing royal execution. |
| **Queen (Q)** | Moves any number of unoccupied squares **horizontally, vertically, or diagonally**. | *Royal Greatsword Flourish* — Executes a rapid 3-strike steel fencing combo and spinning cleave. |
| **Rook (R)** | Moves any number of unoccupied squares **horizontally (along a rank) or vertically (along a file)**. | *Siege Catapult Barrage* — Deploys a timber mangonel catapult and hurls a flaming iron-banded boulder. |
| **Bishop (B)** | Moves any number of unoccupied squares **diagonally** (always stays on its starting square color). | *Inquisitor's Mace Smash* — Hoists a gilded flanged war mace overhead and crushes the foe into rubble. |
| **Knight (N)** | Moves in an **"L" shape**: two squares along a rank or file and one square perpendicular (one of the closest squares not on the same rank, file, or diagonal). **Can jump over other pieces.** | *Tournament Lance Charge* — Lowers a striped jousting lance and gallops into a splintering cavalry charge. |
| **Pawn (P)** | Moves **straight forward one square** if unoccupied. From its starting rank (`2` for White, `7` for Black), it may optionally advance **two squares** if both squares are unoccupied. Captures **one square diagonally forward**. | *Pike & Shield Wall* — Advances behind an iron-rimmed heater shield for a shield-bash and halberd thrust. |

> **Special Piece-vs-Piece Medieval Duels:** Iconic matchups trigger bespoke animations — including **Bishop × Knight** (*Crozier Hook & Unhorse*), **Knight × Knight** (*Grand Tournament Joust*), **Queen × Queen** (*Duel of the Crowns* swordfight), **Pawn × Queen** (*Crossbow Regicide*), **Rook × Knight** (*Iron Portcullis Trap*), **Knight × Queen** (*Cavalry Sabre Vault*), **King × Queen** (*Shield-Wall Execution*), and **Bishop × Rook** (*Greek Fire Breach*).

### Special Moves (Article 3.7 & 3.8)

1. **Castling (Article 3.8.2):**
   - A combined move of the King and either Rook of the same color on the first rank, counted as a single King move.
   - **Execution:** Move the King **two squares** toward the Rook (`e1→g1` kingside or `e1→c1` queenside for White; `e8→g8` or `e8→c8` for Black), and transfer that Rook over the King to the square the King just crossed (`h1→f1` or `a1→d1`).
   - **All 5 Conditions Must Hold:**
     1. Neither the King nor the participating Rook has previously moved in the game.
     2. All squares between the King and the Rook are vacant.
     3. The King is **not currently in check**.
     4. The King does **not pass through** any square attacked by an opponent's piece.
     5. The King does **not land on** a square attacked by an opponent's piece.

2. **En Passant Capture (Article 3.7.d):**
   - If a Pawn advances **two squares** from its starting rank in a single move and lands directly adjacent (on the same rank) to an opponent's Pawn, the opponent's Pawn may capture it **as if it had only moved one square**.
   - The capturing Pawn moves diagonally forward onto the vacant square the enemy Pawn just skipped over, and the enemy Pawn is removed from the board.
   - **Timing:** An *en passant* capture is **only legal on the very next move** immediately following the two-square advance; otherwise the right is forfeited.

3. **Pawn Promotion (Article 3.7.e):**
   - When a Pawn reaches the furthest rank from its starting position (**Rank 8** for White, **Rank 1** for Black), it **must** be exchanged as part of the same move for a **Queen, Rook, Bishop, or Knight** of the same color.
   - The player's choice is not restricted to previously captured pieces (e.g., a player may have two or more Queens). The promoted piece's powers take effect immediately (including delivering immediate check or checkmate).

---

## Article 4 — The Act of Moving Pieces (Over-the-Board Etiquette)

- **Touch-Move Rule (4.1–4.3):** In over-the-board tournament play, if a player on turn deliberately touches one of their own pieces with the intention of moving it, they must move that piece if it has a legal move. If they touch an opponent's piece, they must capture it if legally possible.
- **Adjusting (*J'adoube*):** A player wishing to adjust a piece neatly on its square must first announce *"I adjust"* (or *"J'adoube"*).
- **Castling Order:** In physical play, the King must be touched first when castling.

---

## Article 5 — Completion of the Game

- **Win by Checkmate (5.1.1):** The player who delivers checkmate immediately wins the game.
- **Win by Resignation (5.1.2):** A player who declares resignation immediately loses the game.
- **Win on Time (Article 6.9):** When playing with chess clocks, if a player's clock reaches zero (flag fall), the opponent wins provided the opponent could still checkmate by *some* legal sequence of moves; otherwise the game is a draw.
- **Drawn Game (5.2):** The game ends in a draw if any of the conditions in Article 9 occur.

---

## Article 9 — The Drawn Game

A game of chess ends in a **Draw** (½–½) under any of the following official FIDE rules:

1. **Stalemate (Article 5.2.1):** The player whose turn it is to move has **no legal move**, and their King is **not in check**. The game immediately ends in a draw.
2. **Dead Position / Insufficient Material (Article 5.2.2 & 9.6):** A position is reached from which neither player can checkmate the opponent's King by *any* possible series of legal moves. Common examples:
   - King vs. King
   - King + Bishop vs. King
   - King + Knight vs. King
   - King + Bishop vs. King + Bishop (with both bishops on squares of the same color)
3. **Draw by Mutual Agreement (Article 9.1):** One player offers a draw and the opponent accepts.
4. **Threefold Repetition (Article 9.2):** The exact same position occurs (or is about to occur) **three times** with the same player to move, the same pieces on the same squares, and identical castling and *en passant* rights. (Automatically claimable/detected in this app.)
5. **The 50-Move Rule (Article 9.3):** 50 consecutive full moves (100 half-moves / plies) have been completed by both players without **any Pawn move** and without **any capture**.
6. **Automatic Draws — Fivefold Repetition & 75-Move Rule (Article 9.6):** Under FIDE tournament rules, if the same position occurs **5 times** or **75 consecutive full moves** occur without a Pawn move or capture, the game is drawn automatically even without a player claim.

---

## Standard Algebraic Notation (SAN) Quick Guide

Moves in the game's history log follow official FIDE Standard Algebraic Notation:
- Piece letters: **`K`** King, **`Q`** Queen, **`R`** Rook, **`B`** Bishop, **`N`** Knight, *(no letter for Pawns)*.
- Capture: **`x`** (e.g., `Nxf6`, `exd5`).
- Castling: **`O-O`** (kingside), **`O-O-O`** (queenside).
- Pawn promotion: **`=Q`**, **`=R`**, **`=B`**, **`=N`** (e.g., `e8=Q`).
- Check: **`+`**; Checkmate: **`#`**.
