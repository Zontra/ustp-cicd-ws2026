import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLUMNS, ROWS, SHAPES, createBoard, createBag, createPiece,
  collision, rotate, dropDistance, placePiece, clearLines, lineClearStats,
} from '../src/game-logic.ts';

test('board contains 20 rows of 10 empty cells', () => {
  const board = createBoard();
  assert.equal(board.length, 20);
  assert.ok(board.every(row => row.length === 10 && row.every(cell => cell === null)));
});

test('board rows are independent arrays', () => {
  const board = createBoard();
  board[0][0] = 'T';
  assert.equal(board[1][0], null);
});

test('seven-piece bag contains every tetromino exactly once', () => {
  for (const random of [() => 0, () => 0.5, () => 0.999]) {
    assert.deepEqual(createBag(random).sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
  }
  assert.equal(createBag().length, 7);
});

test('a new I piece spawns horizontally centered', () => {
  assert.deepEqual(createPiece('I'), { type: 'I', matrix: [[1, 1, 1, 1]], x: 3, y: 0 });
});

test('piece matrices do not mutate shared shapes or other pieces', () => {
  const piece = createPiece('T');
  piece.matrix[0][1] = 0;
  assert.equal(createPiece('T').matrix[0][1], 1);
  assert.equal(SHAPES.T[0][1], 1);
});

test('an empty board allows a legal move', () => {
  assert.equal(collision(createBoard(), createPiece('O'), 1, 1), false);
});

test('left wall blocks a move', () => {
  const piece = { ...createPiece('O'), x: 0 };
  assert.equal(collision(createBoard(), piece, -1), true);
});

test('right wall blocks a move', () => {
  const piece = { ...createPiece('O'), x: COLUMNS - 2 };
  assert.equal(collision(createBoard(), piece, 1), true);
});

test('floor blocks a move', () => {
  const piece = { ...createPiece('O'), y: ROWS - 2 };
  assert.equal(collision(createBoard(), piece, 0, 1), true);
});

test('occupied cell blocks a falling piece', () => {
  const board = createBoard();
  const piece = createPiece('O');
  board[2][piece.x] = 'J';
  assert.equal(collision(board, piece, 0, 1), true);
});

test('empty cells in a tetromino do not collide', () => {
  const board = createBoard();
  const piece = createPiece('T');
  board[0][piece.x] = 'J';
  assert.equal(collision(board, piece), false);
});

test('cells above the board are allowed', () => {
  assert.equal(collision(createBoard(), { ...createPiece('O'), y: -2 }), false);
});

test('rotation is clockwise and leaves the original matrix unchanged', () => {
  const matrix = [[0, 1, 0], [1, 1, 1]];
  assert.deepEqual(rotate(matrix), [[1, 0], [1, 1], [1, 0]]);
  assert.deepEqual(matrix, [[0, 1, 0], [1, 1, 1]]);
});

test('four rotations restore every tetromino', () => {
  for (const matrix of Object.values(SHAPES)) {
    assert.deepEqual(rotate(rotate(rotate(rotate(matrix)))), matrix);
  }
});

test('collision checks a proposed rotated shape', () => {
  const piece = { ...createPiece('I'), matrix: [[1], [1], [1], [1]], x: 9 };
  assert.equal(collision(createBoard(), piece, 0, 0, rotate(piece.matrix)), true);
});

test('hard drop reaches the floor without changing the piece', () => {
  const piece = createPiece('O');
  assert.equal(dropDistance(createBoard(), piece), 18);
  assert.equal(piece.y, 0);
});

test('hard drop stops above an occupied cell', () => {
  const board = createBoard();
  const piece = createPiece('O');
  board[10][piece.x] = 'I';
  assert.equal(dropDistance(board, piece), 8);
});

test('hard drop returns zero when already at the floor', () => {
  assert.equal(dropDistance(createBoard(), { ...createPiece('O'), y: 18 }), 0);
});

test('locking a T piece fills only its four occupied cells', () => {
  const board = createBoard();
  const piece = { ...createPiece('T'), y: 18 };
  placePiece(board, piece);
  assert.deepEqual(board[18].slice(piece.x, piece.x + 3), [null, 'T', null]);
  assert.deepEqual(board[19].slice(piece.x, piece.x + 3), ['T', 'T', 'T']);
  assert.equal(board.flat().filter(cell => cell !== null).length, 4);
});

test('locking ignores cells above the board', () => {
  const board = createBoard();
  placePiece(board, { ...createPiece('O'), y: -1 });
  assert.equal(board.flat().filter(cell => cell !== null).length, 2);
});

test('no completed lines leaves the board unchanged', () => {
  const board = createBoard();
  board[19][0] = 'I';
  assert.deepEqual(clearLines(board), { board, cleared: 0 });
});

test('a completed line disappears and the row above falls', () => {
  const board = createBoard();
  board[19].fill('I');
  board[18][2] = 'T';
  const result = clearLines(board);
  assert.equal(result.cleared, 1);
  assert.equal(result.board.length, ROWS);
  assert.equal(result.board[19][2], 'T');
  assert.ok(result.board[0].every(cell => cell === null));
});

test('four completed lines can be cleared together', () => {
  const board = createBoard();
  for (let y = 16; y < 20; y++) board[y].fill('I');
  const result = clearLines(board);
  assert.equal(result.cleared, 4);
  assert.deepEqual(result.board, createBoard());
});

test('line rewards are 100, 300, 500 and 800 points at level 1', () => {
  for (const [cleared, reward] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
    assert.equal(lineClearStats(0, 0, 1, cleared).score, reward);
  }
});

test('line rewards use the current level and add to the score', () => {
  assert.deepEqual(lineClearStats(50, 20, 3, 2), { score: 950, lines: 22, level: 3 });
});

test('clearing the tenth line advances the level', () => {
  assert.deepEqual(lineClearStats(0, 9, 1, 1), { score: 100, lines: 10, level: 2 });
});

test('no cleared lines does not change score, lines or level', () => {
  assert.deepEqual(lineClearStats(50, 10, 2, 0), { score: 50, lines: 10, level: 2 });
});

test('placing the final piece completes a line and earns the reward', () => {
  const board = createBoard();
  board[19].fill('J', 0, 6);
  const piece = { ...createPiece('I'), x: 6, y: 19 };
  assert.equal(collision(board, piece), false);
  placePiece(board, piece);
  const result = clearLines(board);
  assert.equal(result.cleared, 1);
  assert.deepEqual(lineClearStats(0, 0, 1, result.cleared), { score: 100, lines: 1, level: 1 });
  assert.deepEqual(result.board, createBoard());
});
