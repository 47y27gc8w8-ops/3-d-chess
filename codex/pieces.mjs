import {PAWN, KNIGHT, BISHOP, ROOK, UNICORN, QUEEN, KING} from './engine.mjs';

function cylinder(profile, segments = 14, start = 0, end = Math.PI * 2) {
  const faces = [];
  for (let i = 1; i < profile.length; i++) {
    const [y0, r0] = profile[i-1];
    const [y1, r1, trim] = profile[i];
    for (let s = 0; s < segments; s++) {
      const a = start + s * (end-start)/segments;
      const b = start + (s+1) * (end-start)/segments;
      faces.push({trim, vertices: [
        [Math.cos(a)*r0,y0,Math.sin(a)*r0], [Math.cos(a)*r1,y1,Math.sin(a)*r1],
        [Math.cos(b)*r1,y1,Math.sin(b)*r1], [Math.cos(b)*r0,y0,Math.sin(b)*r0]
      ]});
    }
  }
  return faces;
}
function silhouette(outline, thickness, trim = 0) {
  const faces = [];
  const front = outline.map(([x,y]) => [x,y,thickness]);
  const back = outline.map(([x,y]) => [x,y,-thickness]);
  faces.push({vertices: front, trim}, {vertices: [...back].reverse(), trim});
  for (let i=0; i<outline.length; i++) {
    const next = (i+1) % outline.length;
    faces.push({trim, vertices: [front[next], front[i], back[i], back[next]]});
  }
  return faces;
}
function sphere(y, radius, segments = 12, trim = 0) {
  return cylinder(Array.from({length: 9}, (_, i) => {
    const angle = i * Math.PI / 8;
    return [y-radius*Math.cos(angle), radius*Math.sin(angle), trim];
  }), segments);
}

const base = cylinder([[0,0],[0,.35],[.035,.38],[.10,.38],[.123,.34,1],[.15,.31],[.174,.25]]);
const knit = [[-.21,.18],[.19,.18],[.13,.29],[.05,.39],[.21,.54],[.26,.67],
  [.18,.73],[.034,.74],[-.05,.83],[-.08,.75],[-.22,.67],[-.27,.53],[-.27,.40],[-.19,.28]];
const stem = (neck = .55) => cylinder([[.17,.23],[.27,.21],[.44,.135],[neck,.145],[neck+.035,.22,1],[neck+.07,.19]]);
const eye = (x,y) => [-.108,.108].map(z => ({
  trim: 2, vertices: [[x-.025,y,z],[x,y-.018,z],[x+.025,y,z],[x,y+.018,z]]
}));

export const meshes = {
  [PAWN]: [...base, ...cylinder([[.17,.22],[.23,.2],[.37,.115],[.43,.15,1],[.47,.115]]), ...sphere(.565,.145)],
  [KNIGHT]: [...base, ...silhouette(knit,.107), ...eye(.105,.66)],
  [BISHOP]: [...base, ...stem(.52), ...cylinder([[.58,.12],[.65,.177],[.74,.17],[.86,.09],[.91,0]]),
    ...silhouette([[.015,.73],[.13,.88],[.15,.86],[.048,.716]],.132,2), ...sphere(.918,.047,9,1)],
  [ROOK]: [...base, ...cylinder([[.17,.242],[.31,.217],[.56,.196],[.6,.26,1],[.69,.27],[.735,.25],[.735,0]]),
    ...Array.from({length: 5}, (_, i) => {
      const angle = i * Math.PI * .4;
      const end = angle + .60;
      const cap = cylinder([[.73,.26],[.843,.259],[.843,.165],[.733,.165]],4,angle,end);
      const edge = a => [[Math.cos(a)*.26,.73,Math.sin(a)*.26],[Math.cos(a)*.259,.843,Math.sin(a)*.259],
        [Math.cos(a)*.165,.843,Math.sin(a)*.165],[Math.cos(a)*.165,.73,Math.sin(a)*.165]];
      return [...cap,{vertices:edge(angle).reverse()},{vertices:edge(end)}];
    }).flat()],
  [UNICORN]: [...base, ...silhouette(knit,.104), ...eye(.105,.66),
    ...silhouette([[.13,.727],[.17,.68],[.37,1.03]],.042,1)],
  [QUEEN]: [...base, ...stem(.62), ...cylinder([[.68,.154],[.72,.2],[.85,.26],[.854,.17,1],[.79,.1],[.79,0]]),
    ...Array.from({length: 7}, (_, i) => {
      const a = i * Math.PI * 2 / 7;
      return sphere(.876,.047,8,1).map(face => ({...face, vertices: face.vertices.map(([x,y,z]) => [x+Math.cos(a)*.235,y,z+Math.sin(a)*.235])}));
    }).flat(), ...sphere(.901,.092,12,1)],
  [KING]: [...base, ...stem(.63), ...cylinder([[.69,.17],[.76,.23],[.825,.23],[.85,.158,1],[.85,0]]),
    ...silhouette([[-.05,.82],[.05,.82],[.05,.92],[.15,.92],[.15,.987],[.05,.987],
      [.05,1.105],[-.05,1.105],[-.05,.987],[-.15,.987],[-.15,.92],[-.05,.92]],.046,1)]
};
