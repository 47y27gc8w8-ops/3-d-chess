import {readFile, writeFile} from 'node:fs/promises';

const files = ['engine','bot','pieces','effects','scene','bot-worker','app'];
const sources = Object.fromEntries(await Promise.all(files.map(async name => [
  name, await readFile(new URL(name+'.mjs',import.meta.url),'utf8')
])));
const imports = /^import \{([^}]+)\} from '\.\/([\w-]+)\.mjs';$/gm;
const exports = {
  engine:'PAWN, KNIGHT, BISHOP, ROOK, UNICORN, QUEEN, KING, names, letters, promotions, size, at, coords, cells, label, newGame, attacked, inCheck, legalMoves, play, positionKey, moveRule, outcome',
  bot:'evaluate, chooseMove, levels, values',
  pieces:'meshes',
  effects:'captureStyle, makeParticles, drawImpact, playSound',
  scene:'Scene'
};

function bundle(names) {
  return names.map(name => {
    const source = sources[name].replace(imports, (_,bindings,dependency) =>
      'const {'+bindings+'} = modules['+JSON.stringify(dependency)+'];'
    ).replace(/^export /gm,'');
    return 'modules['+JSON.stringify(name)+'] = (()=>{\n'+source+
      (exports[name] ? '\nreturn {'+exports[name]+'};' : '')+'\n})();';
  }).join('\n');
}

const worker = 'const modules={};\n'+bundle(['engine','bot','bot-worker']);
sources.app=sources.app.replace("new Worker(new URL('./bot-worker.mjs',import.meta.url),{type:'module'})",'new Worker(createWorkerURL())');
const script = `(() => {
'use strict';
const modules={};
let workerURL;
function createWorkerURL() {
  workerURL ??= URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}));
  return workerURL;
}
try {
${bundle(['engine','bot','pieces','effects','scene','app'])}
} catch (error) {
  console.error(error);
  document.getElementById('startup-message').textContent='The board could not load. Try opening this file in an up-to-date browser.';
}
})();`;
const read = file => readFile(new URL(file,import.meta.url),'utf8');
const [page,styles,rules]=await Promise.all([read('index.html'),read('styles.css'),read('rules.html')]);
const ruleText = rules.match(/<article[^>]*>([\s\S]*?)<\/article>/)[1];
const single = page
  .replace('href="./"','href="#"')
  .replace('<link rel="stylesheet" href="./styles.css">',()=>'<style>\n'+styles+'\n</style>')
  .replace(/(<div class="dialog-body" id="rule-summary">)[\s\S]*?(<\/div>)/,(_,open,close)=>open+ruleText+close)
  .replace(/<!-- GAME_STARTUP -->[\s\S]*?<!-- GAME_STARTUP_END -->/,()=>'<script>\n'+script+'\n</script>');
await writeFile(new URL('raum-chess.html',import.meta.url),single);
console.log('Built raum-chess.html');
