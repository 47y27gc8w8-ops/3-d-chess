import {newGame, legalMoves, play, inCheck, outcome, positionKey, names, letters, label, cells, at, PAWN, UNICORN} from './engine.mjs';
import {chooseMove, evaluate} from './bot.mjs';
import {Scene} from './scene.mjs';
import {captureStyle, drawImpact, makeParticles, playSound} from './effects.mjs';

const $ = id => document.getElementById(id);
const icons = ['', '♟', '♞', '♝', '♜', '♞', '♛', '♚'];
const sideName = side => side > 0 ? 'White' : 'Black';
const pieceName = piece => names[Math.abs(piece)];
const glyph = piece => Math.abs(piece) === UNICORN
  ? '<span class="unicorn-glyph" aria-hidden="true">♞</span>' : icons[Math.abs(piece)];
const setPressed = (element, active) => element.setAttribute('aria-pressed', String(active));
const actionDialog = $('action-dialog');
const settings = {mode:'bot', difficulty:'normal', view:'3d', level:-1, sound:false};
try { settings.sound = localStorage.getItem('raum.sound') === 'on'; } catch { /* Preferences are optional. */ }

let state = newGame();
let states = [state];
let moves = [];
let legal = legalMoves(state);
let selected = -1;
let targets = new Set();
let result = null;
let busy = false;
let worker;
let botTimer;
let demoFrame;
let botGeneration = 0;
let selectedHover = -1;

const scene = new Scene($('board'), select, hoverSquare);
if (!scene.ctx) {
  settings.view='flat';
  $('view-3d').disabled=true;
  $('view-3d').title='This browser does not provide a 2-D canvas for drawing the cube.';
}
const flatSquares = [];
for (let l=0; l<5; l++) {
  const group = document.createElement('section');
  group.className = 'flat-level';
  group.dataset.level = l;
  const heading = document.createElement('h3');
  heading.textContent = 'Level ' + 'ABCDE'[l];
  group.append(heading);
  const grid = document.createElement('div');
  grid.className = 'flat-grid';
  for (let r=4; r>=0; r--) for (let x=0; x<5; x++) {
    const square = at(x,r,l);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = (x+r+l)%2 ? 'square dark' : 'square';
    button.addEventListener('click',() => select(square));
    button.addEventListener('pointerenter',() => hoverSquare(square));
    button.addEventListener('pointerleave',() => hoverSquare(-1));
    button.addEventListener('focus',() => hoverSquare(square));
    button.addEventListener('blur',() => hoverSquare(-1));
    grid.append(button);
    flatSquares[square] = button;
  }
  group.append(grid);
  $('flat').append(group);
}

function hoverSquare(square) {
  selectedHover = square;
  const piece = state.board[square];
  $('cell-info').textContent = square < 0 ? '' : label(square)+(piece ? ' · '+sideName(piece)+' '+pieceName(piece) : '');
}

function updatePosition() {
  legal = legalMoves(state);
  result = outcome(state, legal);
}

function refresh() {
  const checked = inCheck(state) ? state.kings[state.turn > 0 ? 0 : 1] : -1;
  const isBot = settings.mode === 'bot' && state.turn < 0;
  const last = moves.at(-1);
  scene.update({state,selection:selected,targets,last,checked});
  hoverSquare(selectedHover);
  for (let i=0; i<flatSquares.length; i++) {
    const button=flatSquares[i], piece=state.board[i];
    const old=Number(button.dataset.piece);
    if (old!==piece) {
      button.dataset.piece=piece;
      button.innerHTML=piece?'<span class="piece '+(piece<0?'black':'')+'" aria-hidden="true">'+glyph(piece)+'</span>':'';
    }
    button.classList.toggle('selected', i===selected);
    button.classList.toggle('target', targets.has(i));
    button.classList.toggle('last', Boolean(last&&(last.to===i||last.from===i)));
    button.classList.toggle('checked', i===checked);
    button.setAttribute('aria-label', label(i)+(piece ? ', '+sideName(piece)+' '+pieceName(piece) : ', empty')+
      (i===selected ? ', selected' : '')+(targets.has(i) ? ', legal destination' : ''));
  }

  $('turn-emblem').classList.toggle('black',state.turn<0);
  $('turn-light').classList.toggle('inactive',state.turn<0||Boolean(result));
  $('turn-label').textContent=result ? result.reason : isBot ? settings.difficulty==='ultra'?'ULTRA HARD BOT':settings.difficulty.toUpperCase()+' BOT' : checked>=0 ? 'CHECK' : 'TO MOVE';
  $('turn-name').textContent=result ? result.winner ? sideName(result.winner)+' wins' : 'Draw' :
    isBot ? 'Computer thinking…' : sideName(state.turn)+(checked>=0?' in check':' to move');
  $('undo').disabled=!moves.length||busy;
  $('draw').disabled=Boolean(result)||isBot||busy;
  $('resign').disabled=Boolean(result)||isBot||busy;
  setPressed($('mode-bot'),settings.mode==='bot');
  setPressed($('mode-local'),settings.mode==='local');
  $('bot-settings').hidden=settings.mode!=='bot';
  for (const button of $('difficulty').querySelectorAll('button')) setPressed(button,button.dataset.difficulty===settings.difficulty);
  for (const button of $('level-buttons').querySelectorAll('button')) {
    const level = Number(button.dataset.level);
    setPressed(button,level===settings.level);
    button.classList.toggle('has-targets',level>=0&&[...targets].some(i=>cells[i][2]===level));
  }
  updateView();
  setPressed($('sound'),settings.sound);
  $('sound-label').textContent=settings.sound?'Sound on':'Sound off';
  updateHistory();
}

function updateView() {
  const flat=settings.view==='flat';
  $('board').style.visibility=flat?'hidden':'visible';
  $('flat').hidden=!flat;
  $('camera-controls').hidden=flat;
  if (!flat) $('flat-fx').hidden=true;
  $('flat').classList.toggle('single',settings.level>=0);
  for (const group of $('flat').children) group.hidden=settings.level>=0&&Number(group.dataset.level)!==settings.level;
  setPressed($('view-flat'),flat);
  setPressed($('view-3d'),!flat);
  $('board-hint').innerHTML = flat
    ? '<span class="hint-icon" aria-hidden="true">▦</span> Select a piece and a highlighted destination'
    : '<span class="hint-icon" aria-hidden="true">✥</span> Drag to orbit <span class="separator">·</span> Select a piece to see legal moves';
  scene.invalidate();
}

function updateHistory() {
  const history=$('history');
  const signature=moves.map(move => [move.from,move.to,move.promotion].join('-')).join(',');
  if (history.dataset.signature===signature) return;
  history.dataset.signature=signature;
  history.replaceChildren();
  const captured=[[],[]];
  for (let i=0;i<moves.length;i+=2) {
    const row=document.createElement('div');
    row.className='history-row';
    const number=document.createElement('span');
    number.textContent=String(i/2+1).padStart(2,'0');
    row.append(number);
    for (const move of moves.slice(i,i+2)) {
      const entry=document.createElement('span');
      entry.className='notation';
      entry.textContent=(Math.abs(move.piece)===PAWN?'':letters[Math.abs(move.piece)])+
        label(move.from)+(move.capture?'×':'–')+label(move.to)+(move.promotion?'='+letters[move.promotion]:'')+(move.check?'+':'');
      entry.title=entry.textContent;
      row.append(entry);
      if (move.capture) captured[move.piece>0?0:1].push(move.capture);
    }
    history.append(row);
  }
  if (!moves.length) {
    const empty=document.createElement('p');
    empty.textContent='No moves yet';
    history.append(empty);
  }
  history.scrollTop=history.scrollHeight;
  for (const [i,id] of ['white-captures','black-captures'].entries()) {
    $(id).innerHTML=captured[i].map(glyph).join('')||'—';
    $(id).setAttribute('aria-label',captured[i].map(pieceName).join(', ')||'None');
  }
}

function select(square) {
  if (busy||result||(settings.mode==='bot'&&state.turn<0)) return;
  if (targets.has(square)) {
    const options = legal.filter(m=>m.from===selected&&m.to===square);
    if (options.length>1) {
      prompt('Promote pawn','Choose the piece for '+label(square)+'.',
        options.map(move => ({label:icons[move.promotion]+' '+pieceName(move.promotion), run:()=>commit(move)})));
    } else commit(options[0]);
    return;
  }
  selected=state.board[square]*state.turn>0&&square!==selected ? square : -1;
  targets=new Set(legal.filter(m=>m.from===selected).map(m=>m.to));
  refresh();
}

function focusLevel(level) {
  settings.level=level;
  scene.focusLevel(level);
  refresh();
}

function showBanner(type) {
  const banner=$('capture-banner');
  banner.style.setProperty('--impact',captureStyle[type].color);
  banner.textContent=names[type]+' · '+captureStyle[type].name;
  banner.hidden=false;
}

function animateFlat(move, demo=false) {
  if (settings.view!=='flat' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const overlay=$('flat-fx'), ctx=overlay.getContext('2d');
  if (!ctx) return;
  const board=$('viewport').getBoundingClientRect();
  const source=flatSquares[move.from].getBoundingClientRect();
  const target=flatSquares[move.to].getBoundingClientRect();
  if (!source.width||!target.width) return;
  const dpr=Math.min(2,devicePixelRatio||1), scale=target.width;
  overlay.width=Math.round(board.width*dpr);
  overlay.height=Math.round(board.height*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  overlay.hidden=false;
  const type=Math.abs(move.piece);
  const capture=demo||move.capture;
  const origin=[(source.left-board.left+source.width/2)/scale,0,(source.top-board.top+source.height/2)/scale];
  const end=[(target.left-board.left+scale/2)/scale,0,(target.top-board.top+target.height/2)/scale];
  const project=([x,y,z])=>[x*scale,(z-y*.8)*scale];
  const fx={type,target:end,origin,particles:capture?makeParticles(type):[]};
  const impact=capture?365:260, duration=impact+(capture?captureStyle[type].finish:0);
  const start=performance.now();
  function frame(now) {
    const elapsed=now-start;
    ctx.clearRect(0,0,board.width,board.height);
    if (elapsed>=duration||settings.view!=='flat') {
      overlay.hidden=true;
      return;
    }
    if (elapsed<impact) {
      const t=Math.max(0,elapsed/impact);
      const p=project([origin[0]+(end[0]-origin[0])*t,Math.sin(Math.PI*t)*.85,origin[2]+(end[2]-origin[2])*t]);
      ctx.font='bold '+(scale*.88)+'px "DejaVu Sans",sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=move.piece>0?'#f8ecd3':'#dcc7ff';ctx.shadowColor='#182526';ctx.shadowBlur=5;
      ctx.fillText(type===UNICORN?'♘':icons[type],...p);
      ctx.shadowBlur=0;
    }
    if (capture) drawImpact(ctx,fx,elapsed-impact,project,scale);
    demoFrame=requestAnimationFrame(frame);
  }
  cancelAnimationFrame(demoFrame);
  demoFrame=requestAnimationFrame(frame);
}

function commit(move) {
  if (!move||busy||result) return;
  busy=true;
  selected=-1;
  targets=new Set();
  const crosses=cells[move.from][2]!==cells[move.to][2];
  if (settings.level>=0 && (crosses||cells[move.to][2]!==settings.level)) focusLevel(-1);
  animateFlat(move);
  scene.animate(move, () => {
    state=play(state,move);
    moves.push({...move,check:inCheck(state)});
    states.push(state);
    updatePosition();
    refresh();
    playSound(move.capture ? Math.abs(move.piece) : 0, settings.sound);
    if (move.capture) showBanner(Math.abs(move.piece));
  }, () => {
    busy=false;
    $('capture-banner').hidden=true;
    refresh();
    startBot();
  });
  refresh();
}

function stopBot() {
  botGeneration++;
  clearTimeout(botTimer);
  worker?.terminate();
  worker=undefined;
}

function startBot() {
  if (settings.mode!=='bot'||state.turn>0||result||busy||worker) return;
  const generation=++botGeneration;
  botTimer=setTimeout(() => {
    if (generation!==botGeneration) return;
    try {
      worker=new Worker(new URL('./bot-worker.mjs',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if (generation!==botGeneration) return;
        stopBot();
        if (data.draw) {
          result={winner:0,reason:data.draw};
          refresh();
        } else commit(data.move);
      };
      worker.onerror=() => {
        if (generation!==botGeneration) return;
        stopBot();
        commit(chooseMove(state,settings.difficulty,states.map(positionKey)));
      };
      worker.postMessage({state,difficulty:settings.difficulty,keys:states.map(positionKey)});
    } catch {
      stopBot();
      commit(chooseMove(state,settings.difficulty,states.map(positionKey)));
    }
  },180);
}

function clearAnimation() {
  scene.cancelAnimation();
  cancelAnimationFrame(demoFrame);
  $('flat-fx').hidden=true;
  $('capture-banner').hidden=true;
  busy=false;
}

function resetMatch() {
  stopBot();
  clearAnimation();
  state=newGame();
  states=[state];
  moves=[];
  selected=-1;
  targets=new Set();
  updatePosition();
  focusLevel(-1);
}

function undo() {
  if (!moves.length||busy) return;
  stopBot();
  const plies=settings.mode==='bot'&&state.turn===1 ? Math.min(2,moves.length) : 1;
  moves.splice(-plies,plies);
  states.splice(-plies,plies);
  state=states.at(-1);
  selected=-1;
  targets=new Set();
  updatePosition();
  refresh();
  startBot();
}

function prompt(title, description, choices) {
  $('action-title').textContent=title;
  $('action-description').textContent=description;
  $('action-buttons').replaceChildren();
  for (const item of choices) {
    const button=document.createElement('button');
    button.type='button';
    button.className='button';
    button.textContent=item.label;
    button.addEventListener('click',()=>{
      actionDialog.close();
      item.run?.();
    });
    $('action-buttons').append(button);
  }
  actionDialog.showModal();
}

function switchMode(mode) {
  if (settings.mode===mode) return;
  const change=()=>{settings.mode=mode;resetMatch();};
  if ((moves.length||busy)&&!result) prompt('Change playing mode?','This starts a fresh match.',[{label:'Keep playing'},{label:'Change mode',run:change}]);
  else change();
}

function draw() {
  const same=states.filter(p=>positionKey(p)===positionKey(state)).length;
  const finish=reason=>{stopBot();result={winner:0,reason};refresh();};
  if (same>=3) {
    finish('Threefold repetition');
  } else if (settings.mode==='local') {
    prompt('Draw offer',sideName(-state.turn)+', do you accept the draw?',[
      {label:'Decline'},{label:'Accept draw',run:()=>finish('Draw by agreement')}
    ]);
  } else if (evaluate(state)>=160) {
    finish('Draw by agreement');
  } else {
    prompt('Draw declined','The computer chose to continue playing.',[{label:'Continue'}]);
  }
}

function gallery(type) {
  if (busy) return;
  $('gallery-dialog').close();
  focusLevel(-1);
  const paths = {
    1:[[2,1,2],[3,2,2]],2:[[0,1,2],[2,2,2]],3:[[0,0,2],[2,2,2]],
    4:[[0,2,2],[2,2,2]],5:[[1,1,1],[2,2,2]],6:[[0,0,0],[2,2,2]],7:[[1,2,2],[2,2,2]]
  };
  const [from,to]=paths[type].map(c=>at(...c));
  const demo={from,to,piece:type,capture:-PAWN,promotion:0};
  busy=true;
  animateFlat(demo,true);
  scene.animate(demo,()=>{showBanner(type);playSound(type,settings.sound);},()=>{
    $('capture-banner').hidden=true;
    busy=false;
    refresh();
    startBot();
  },true);
  refresh();
}

$('rules').addEventListener('click',()=>$('rules-dialog').showModal());
$('sound').addEventListener('click',()=>{
  settings.sound=!settings.sound;
  try { localStorage.setItem('raum.sound',settings.sound?'on':'off'); } catch { /* Continue without persistence. */ }
  playSound(0,settings.sound);
  refresh();
});
$('view-3d').addEventListener('click',()=>{settings.view='3d';updateView();});
$('view-flat').addEventListener('click',()=>{settings.view='flat';updateView();});
$('level-buttons').addEventListener('click', e=>{
  const button=e.target.closest('button');
  if (button) focusLevel(Number(button.dataset.level));
});
$('zoom-out').addEventListener('click',()=>scene.zoom(-.15));
$('zoom-in').addEventListener('click',()=>scene.zoom(.15));
$('reset-view').addEventListener('click',()=>scene.reset());
$('mode-bot').addEventListener('click',()=>switchMode('bot'));
$('mode-local').addEventListener('click',()=>switchMode('local'));
$('difficulty').addEventListener('click',e=>{
  const option=e.target.closest('button')?.dataset.difficulty;
  if (!option||option===settings.difficulty) return;
  settings.difficulty=option;
  stopBot();
  refresh();
  startBot();
});
$('undo').addEventListener('click',undo);
$('new').addEventListener('click',()=>{
  if ((moves.length||busy)&&!result) prompt('Start a new game?','The current match will end.',[
    {label:'Keep playing'},{label:'New game',run:resetMatch}
  ]);
  else resetMatch();
});
$('draw').addEventListener('click',draw);
$('resign').addEventListener('click',()=>prompt('Resign this game?',sideName(-state.turn)+' will win.',[
  {label:'Keep playing'},{label:'Resign',run:()=>{result={winner:-state.turn,reason:'Resignation'};refresh();}}
]));
$('gallery').addEventListener('click',()=>{if (!busy&&!(settings.mode==='bot'&&state.turn<0&&!result)) $('gallery-dialog').showModal();});
for (const [type, style] of Object.entries(captureStyle)) {
  const button=document.createElement('button');
  button.type='button';
  button.className='button';
  button.innerHTML='<span aria-hidden="true">'+glyph(Number(type))+'</span> '+names[type]+' · '+style.name;
  button.style.color=style.color;
  button.addEventListener('click',()=>gallery(Number(type)));
  $('gallery-buttons').append(button);
}

refresh();
$('startup-message').hidden=true;
