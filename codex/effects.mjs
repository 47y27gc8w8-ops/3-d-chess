import {PAWN, KNIGHT, BISHOP, ROOK, UNICORN, QUEEN, KING} from './engine.mjs';

export const captureStyle = {
  [PAWN]: {name:'Sparkstrike', color:'#ffb665', finish:840, sound:[310, 148]},
  [KNIGHT]: {name:'Thunder Leap', color:'#71dfff', finish:1050, sound:[240, 65]},
  [BISHOP]: {name:'Prism Slash', color:'#80ffd5', finish:1070, sound:[630, 250]},
  [ROOK]: {name:'Siege Impact', color:'#ff8257', finish:1000, sound:[117, 42]},
  [UNICORN]: {name:'Triagonal Rift', color:'#c494ff', finish:1180, sound:[440, 780]},
  [QUEEN]: {name:'Crown Nova', color:'#ffcf77', finish:1240, sound:[520, 1040]},
  [KING]: {name:'Royal Decree', color:'#a9fbff', finish:1130, sound:[392, 196]}
};
const tau = Math.PI * 2;
const hex = (value, opacity) => value + Math.round(Math.max(0,Math.min(1,opacity))*255).toString(16).padStart(2,'0');

export function makeParticles(type) {
  const count = type === QUEEN ? 58 : type === PAWN ? 22 : 40;
  return Array.from({length:count}, (_, i) => ({
    a: tau*i/count + Math.random()*.26, speed: .35+Math.random()*.92,
    height: Math.random()*.98, size: .025+Math.random()*.06, delay: Math.random()*.17
  }));
}

export function drawImpact(ctx, fx, time, view, scale) {
  const {type,target,origin,particles} = fx;
  const {color,finish} = captureStyle[type];
  const t = Math.max(0,time);
  const fade = Math.max(0,1-t/finish);
  const center = view(target);
  const point = (x,y,z) => view([target[0]+x,target[1]+y,target[2]+z]);
  const path = (points, color, width = 1.5, close = false) => {
    ctx.beginPath();
    for (let i=0; i<points.length; i++) ctx[i?'lineTo':'moveTo'](...points[i].slice(0,2));
    if (close) ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const ring = (radius, height, count, opacity, angle = 0) => path(
    Array.from({length:count}, (_, i) => {
      const a = tau*i/count+angle;
      return point(Math.cos(a)*radius,height,Math.sin(a)*radius);
    }),hex(color,opacity),Math.max(1,scale*.035*fade),true);

  if (time < 0) {
    const charge = 1+time/360;
    if (type === UNICORN || type === BISHOP) {
      path([view(origin),center], hex(color,charge*.52),2);
    }
    if (type === QUEEN || type === KING || type === ROOK) ring(.8+Math.abs(time)*.002,.035, type===ROOK?4:8,charge*.7,tau/8);
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.shadowColor = color;
  ctx.shadowBlur = scale * .23;
  const blast = Math.min(1,t/570);
  const pulse = Math.pow(fade,2);
  if (t < 260) {
    const radius = scale * (.25+blast*1.7);
    const light = ctx.createRadialGradient(center[0],center[1],0,center[0],center[1],radius);
    light.addColorStop(0,hex('#ffffff',.95*(1-t/260)));
    light.addColorStop(.24,hex(color,.7*(1-t/260)));
    light.addColorStop(1,hex(color,0));
    ctx.fillStyle = light;
    ctx.fillRect(center[0]-radius,center[1]-radius,radius*2,radius*2);
  }
  if (type === PAWN) {
    ring(.22+blast*.95,.05,16,pulse);
    for (let i=0; i<7; i++) {
      const a=i*tau/7;
      const r=.12+blast*.7;
      path([point(Math.cos(a)*r,.1,Math.sin(a)*r),point(Math.cos(a)*(r+.16),.21,Math.sin(a)*(r+.16))],hex(color,pulse),2);
    }
  } else if (type === KNIGHT) {
    ring(.4+blast*1.32,.04,20,pulse);
    for (let i=0; i<3; i++) {
      const a=i*tau/3;
      path(Array.from({length:8}, (_, j) => point(Math.cos(a)*j*.09+(j%2)*.17,1.95-j*.27,Math.sin(a)*j*.1)),hex(i===0?'#ffffff':color,pulse*.9),i===0?2.8:1.4);
    }
  } else if (type === BISHOP) {
    for (let i=0;i<3;i++) {
      const shift = i*.19 - .19;
      const span = 1.55 - i*.24;
      path([point(-span+shift,.1,-span),point(shift,.55+blast*.2,0),point(span+shift,1.1,span)],hex(i===1?'#ffffff':color,pulse),4-i);
      path([point(-span+shift,.05,span),point(shift,.55,0),point(span+shift,1.1,-span)],hex(color,pulse*.67),2);
    }
  } else if (type === ROOK) {
    for (let i=0; i<3; i++) ring(.32+Math.max(0,blast-i*.13)*2.1,.035+i*.035,4,fade*(.82-i*.14),tau/8);
    for (const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
      path([point(Math.cos(a)*.15,.01,Math.sin(a)*.15),point(Math.cos(a)*(.55+blast),.04,Math.sin(a)*(.55+blast))],hex(color,pulse),3);
    }
  } else if (type === UNICORN) {
    const from = view(origin);
    path([from, center,point((target[0]-origin[0])*.35,(target[1]-origin[1])*.35,(target[2]-origin[2])*.35)],hex(color,pulse*.9),6);
    for (let i=0;i<3;i++) ring(.55+blast*.85,i*.18,6,fade*.79,t*.009+i*.3);
    path([point(0,1.5,0),point(.46,.55,0),point(0,.03,0),point(-.46,.55,0)],hex('#ffffff',pulse),2,true);
  } else if (type === QUEEN) {
    for (let i=0;i<3;i++) ring(.45+blast*(2.0-i*.37),.04+i*.29,32,fade*(.75-i*.12),t*.004);
    for (let i=0;i<8;i++) {
      const a=i*tau/8+t*.001;
      path([point(Math.cos(a)*.27,.13,Math.sin(a)*.27),point(Math.cos(a)*1.55,.28,Math.sin(a)*1.55)],hex(color,pulse),2.3);
    }
  } else if (type === KING) {
    for (let i=0;i<3;i++) ring(.3+blast*1.65,.02+i*.3,8,fade*.8,t*.004+i*.39);
    path([point(0,2.8,0),point(0,0,0)],hex('#ffffff',pulse),5);
    path([point(-.85,.35,0),point(.85,.35,0)],hex(color,pulse*.85),3);
  }
  for (const p of particles) {
    const k = Math.max(0,blast-p.delay);
    const radius = .16+k*p.speed*(type===QUEEN?2.2:1.45);
    const height = .15+Math.sin(Math.min(1,k)*Math.PI)*p.height;
    const x = Math.cos(p.a)*radius, z = Math.sin(p.a)*radius;
    const [sx,sy] = point(x,height,z);
    ctx.fillStyle = hex(color,fade*(.52+p.height*.45));
    const r = Math.max(.85,scale*p.size*fade);
    if (type === ROOK || type === BISHOP || type === KING) {
      ctx.beginPath();
      ctx.moveTo(sx,sy-r*1.8);
      ctx.lineTo(sx+r,sy);
      ctx.lineTo(sx,sy+r*1.8);
      ctx.lineTo(sx-r,sy);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx,sy,r,0,tau);
      ctx.fill();
    }
  }
  ctx.restore();
}

let audio;
export function playSound(type, enabled) {
  if (!enabled || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const tone = (from, to, duration, volume, waveform, offset = 0) => {
      const start = audio.currentTime + offset;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = waveform;
      osc.frequency.setValueAtTime(from,start);
      osc.frequency.exponentialRampToValueAtTime(to,start+duration);
      gain.gain.setValueAtTime(.001,start);
      gain.gain.exponentialRampToValueAtTime(volume,start+.012);
      gain.gain.exponentialRampToValueAtTime(.001,start+duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start+duration+.012);
    };
    if (!type) tone(440,170,.105,.09,'sine');
    else {
      const [a,b] = captureStyle[type].sound;
      tone(a,b,.38,.11,type===UNICORN||type===QUEEN?'sine':'triangle');
      tone(92,34,.28,.18,'sine');
      tone(a*1.5,b*1.3,.25,.045,'triangle',.05);
    }
  } catch { /* Audio availability varies by device. */ }
}
