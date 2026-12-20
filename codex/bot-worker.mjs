import {chooseMove, evaluate} from './bot.mjs';
import {positionKey} from './engine.mjs';

self.onmessage = ({data: {state, difficulty, keys}}) => {
  const canClaim = keys.filter(key => key === positionKey(state)).length >= 3;
  if (canClaim && evaluate(state) < 25) {
    self.postMessage({draw:'Threefold repetition'});
    return;
  }
  self.postMessage({move:chooseMove(state,difficulty,keys)});
};
