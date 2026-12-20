import assert from 'node:assert/strict';
import test from 'node:test';
import {at, size, names, newGame, inCheck, legalMoves, label, moveRule, outcome, play, positionKey,
  PAWN, KNIGHT, BISHOP, ROOK, UNICORN, QUEEN, KING} from './engine.mjs';
import {chooseMove} from './bot.mjs';

const square = name => at('abcde'.indexOf(name[1]),Number(name[2])-1,'ABCDE'.indexOf(name[0]));
const position = (pieces,turn=1,quiet=0) => {
  const board=new Int8Array(size);
  for (const [name,piece] of Object.entries(pieces)) board[square(name)]=piece;
  return {board,turn,quiet,kings:[board.indexOf(KING),board.indexOf(-KING)]};
};

test('the official initial array is mirrored through the center', () => {
  const game=newGame();
  assert.equal(game.board.filter(piece=>piece>0).length,20);
  assert.equal(game.board.filter(piece=>piece<0).length,20);
  assert.deepEqual([...game.board.slice(25,30)],[BISHOP,UNICORN,QUEEN,BISHOP,UNICORN]);
  assert.deepEqual([...game.board.slice(95,100)],[-UNICORN,-BISHOP,-QUEEN,-UNICORN,-BISHOP]);
  for (let i=0;i<size;i++) assert.ok(game.board[i]===-game.board[size-1-i]);
  assert.equal(legalMoves(game).length,61);
});

test('each sliding and jumping piece reaches the correct cells', () => {
  const expected = [[KNIGHT,24],[BISHOP,24],[ROOK,12],[UNICORN,16],[QUEEN,52]];
  for (const [piece,count] of expected) {
    const game=position({Ab1:KING,Ed5:-KING,Cc3:piece});
    assert.equal(legalMoves(game,square('Cc3')).length,count,names[piece]);
  }
  const game=position({Ae5:-KING,Cc3:KING});
  const kingMoves=legalMoves(game,square('Cc3'));
  assert.equal(kingMoves.length,25);
  assert.ok(!kingMoves.some(move=>label(move.to)==='Bd4'));
});

test('white and black pawns use all five forward captures on the proper axes', () => {
  for (const [side,captures,walks] of [
    [1,['Cb4','Cd4','Db3','Dd3','Dc4'],['Cc4','Dc3']],
    [-1,['Cb2','Cd2','Bb3','Bd3','Bc2'],['Cc2','Bc3']]
  ]) {
    const enemies=Object.fromEntries(captures.map(cell=>[cell,-side*PAWN]));
    const game=position({Aa1:KING,Ee5:-KING,Cc3:side*PAWN,...enemies},side);
    const moves=legalMoves(game,square('Cc3'));
    assert.deepEqual(moves.filter(move=>move.capture).map(m=>label(m.to)).sort(),captures.sort());
    assert.deepEqual(moves.filter(move=>!move.capture).map(m=>label(m.to)).sort(),walks.sort());
  }
});

test('unicorn checks work across levels and pinned pieces may only stay on the attack line', () => {
  const game=position({Aa1:KING,Ea5:-KING,Cc3:QUEEN,Ee5:-UNICORN});
  const moves=legalMoves(game,square('Cc3'));
  assert.ok(!inCheck(game));
  assert.deepEqual(moves.map(move=>label(move.to)).sort(),['Bb2','Dd4','Ee5']);
  game.board[square('Cc3')]=0;
  assert.ok(inCheck(game));
});

test('promotion is offered on the far rank of the far level only', () => {
  const close=position({Aa1:KING,Ea3:-KING,Ec4:PAWN,Dd4:PAWN});
  const options=legalMoves(close,square('Ec4'));
  assert.deepEqual(options.map(move=>move.promotion),[QUEEN,ROOK,BISHOP,UNICORN,KNIGHT]);
  assert.ok(options.every(move=>label(move.to)==='Ec5'));
  const promoted=play(close,options[3]);
  assert.equal(promoted.board[square('Ec5')],UNICORN);
  assert.equal(close.board[square('Ec4')],PAWN);
  assert.ok(legalMoves(close,square('Dd4')).every(move=>!move.promotion));
});

test('spacemate covers all levels and wins before the quiet-move rule', () => {
  const game=position({Cc3:KING,Dd4:QUEEN,Ee5:-KING},-1,100);
  assert.deepEqual(outcome(game),{winner:1,reason:'Spacemate'});
  const ordinary=position({Aa1:KING,Ee5:-KING,Aa2:QUEEN},1,100);
  assert.equal(moveRule(ordinary),50);
  const extended=position({Aa1:KING,Ee5:-KING,Aa2:ROOK,Bc2:BISHOP},1,100);
  assert.equal(moveRule(extended),0);
  extended.quiet=150;
  assert.equal(moveRule(extended),75);
});

test('position identity includes the side to move', () => {
  const game=newGame();
  assert.notEqual(positionKey(game),positionKey({...game,turn:-1}));
  assert.equal(positionKey(game),positionKey(newGame()));
});

test('all bot tiers return legal replies without changing the position', () => {
  const start=newGame();
  const game=play(start,legalMoves(start)[0]);
  const before=positionKey(game);
  const candidates=legalMoves(game);
  for (const level of ['easy','normal','hard','ultra']) {
    const move=chooseMove(game,level,[positionKey(start),before],()=>.4);
    assert.ok(candidates.some(m=>m.from===move.from&&m.to===move.to&&m.promotion===move.promotion),level);
  }
  assert.equal(positionKey(game),before);
});
