# Kucing Jeli rules

Two players, a 6x6 board. Each starts with 8 kittens in their pool. Mango starts.

**Turn.** Place one kitten or cat from your pool on any empty square. It pushes every adjacent piece
(all 8 directions, either colour) one square directly away.

**A neighbour stays put when**
- the square behind it is occupied (`behind`), or
- it is a cat and the placed piece is a kitten (`weight`). Cats push kittens and cats.

Pushed pieces do not push others. A piece pushed off the edge returns to its owner's pool as it was.

**After all pushes finish, for the player who moved:**
1. Three own cats in a line (any direction), or all 8 own cats on the board, wins.
2. Any other line of three own pieces, kittens and cats mixed, leaves the board. Kittens graduate to cats and all three
   go to the pool. With several possible lines, or more than three in a row, the player picks which three.
3. With all 8 pieces on the board and no line, the player picks up one kitten, which graduates.

Lines made for the opponent only resolve at the end of the opponent's own turn.
