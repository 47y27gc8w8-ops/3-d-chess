import {at, cells, names, label, KNIGHT, ROOK, PAWN, UNICORN, QUEEN, KING, BISHOP} from './engine.mjs';
import {meshes} from './pieces.mjs';
import {captureStyle, makeParticles, drawImpact} from './effects.mjs';

const tau = Math.PI * 2;
const defaults = {yaw: -.52, pitch: .32, zoom: 1};
const mix = (a,b,t) => a+(b-a)*t;
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const worldCell = ([x,r,l]) => [x-2+(l-2)*.48, (l-2)*2.04, 2-r];
const world = cells.map(worldCell);
const stars = Array.from({length:122}, (_, i) => [
  ((i*129.641)%149)/149, ((i*i*23.257)%179)/179, .25+(i%6)*.11, .16+(i%7)*.055
]);

export class Scene {
  constructor(canvas, onSelect, onHover) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.onHover = onHover;
    this.camera = {...defaults};
    this.hits = [];
    this.hover = -1;
    this.focus = -1;
    this.level = -1;
    if (typeof ResizeObserver === 'function') {
      this.resize = new ResizeObserver(() => this.invalidate());
      this.resize.observe(canvas);
    } else {
      window.addEventListener('resize', () => this.invalidate());
    }
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this.press = {x:e.clientX,y:e.clientY,yaw:this.camera.yaw,pitch:this.camera.pitch,moved:false};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (this.press) {
        const dx=e.clientX-this.press.x, dy=e.clientY-this.press.y;
        if (Math.hypot(dx,dy)>5 || this.press.moved) {
          this.press.moved=true;
          this.camera.yaw=this.press.yaw+dx*.008;
          this.camera.pitch=clamp(this.press.pitch+dy*.005,.17,.72);
          canvas.classList.add('dragging');
          this.setHover(-1);
          this.invalidate();
          return;
        }
      }
      this.setHover(this.pick(e));
    });
    canvas.addEventListener('pointerup', e => {
      if (this.press && !this.press.moved) {
        const square=this.pick(e);
        if (square >= 0) {
          this.focus=square;
          this.onSelect(square);
        }
      }
      this.press=null;
      canvas.classList.remove('dragging');
    });
    canvas.addEventListener('pointercancel', () => {
      this.press=null;
      canvas.classList.remove('dragging');
    });
    canvas.addEventListener('pointerleave', () => this.setHover(-1));
    canvas.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.zoom(-Math.sign(e.deltaY)*.12);
    }, {passive:false});
    canvas.addEventListener('keydown', e => this.key(e));
    canvas.addEventListener('focus', () => this.invalidate());
    canvas.addEventListener('blur', () => this.invalidate());
  }

  key(e) {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Enter',' '].includes(e.key)) return;
    e.preventDefault();
    let [x,r,l] = cells[this.focus < 0 ? at(2,2,this.level < 0 ? 2 : this.level) : this.focus];
    if (e.key==='ArrowLeft') x--;
    if (e.key==='ArrowRight') x++;
    if (e.key==='ArrowDown') r--;
    if (e.key==='ArrowUp') r++;
    if (e.key==='PageDown' && this.level < 0) l--;
    if (e.key==='PageUp' && this.level < 0) l++;
    this.focus=at(clamp(x,0,4),clamp(r,0,4),this.level < 0 ? clamp(l,0,4) : this.level);
    this.setHover(this.focus);
    if (e.key==='Enter' || e.key===' ') this.onSelect(this.focus);
    this.invalidate();
  }

  setHover(square) {
    if (square===this.hover) return;
    this.hover=square;
    const piece=this.data?.state.board[square];
    if (square >= 0) this.canvas.setAttribute('aria-label', label(square)+(piece ? ', '+(piece>0?'White ':'Black ')+names[Math.abs(piece)] : ', empty')+'. Use arrows and Page Up or Down to navigate. Press Enter to select.');
    this.onHover(square);
    this.invalidate();
  }

  pick(e) {
    const bounds=this.canvas.getBoundingClientRect();
    const x=e.clientX-bounds.left, y=e.clientY-bounds.top;
    for (let i=this.hits.length-1;i>=0;i--) {
      const {index,poly}=this.hits[i];
      let inside=false;
      for (let a=0,b=poly.length-1;a<poly.length;b=a++) {
        const [ax,ay]=poly[a], [bx,by]=poly[b];
        if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
      }
      if (inside) return index;
    }
    return -1;
  }

  update(data) { this.data=data; this.invalidate(); }

  focusLevel(level) {
    this.level=level;
    if (this.focus >= 0 && level >= 0) this.focus=this.focus%25+level*25;
    this.setHover(-1);
    this.invalidate();
  }

  reset() { this.camera={...defaults}; this.invalidate(); }
  zoom(amount) { this.camera.zoom=clamp(this.camera.zoom+amount,.65,1.6);this.invalidate(); }

  animate(move, onImpact, onEnd, demo = false) {
    const capture = demo || Boolean(move.capture);
    const type=Math.abs(move.piece);
    const impact= capture ? 365 : 260;
    const duration=impact+(capture ? captureStyle[type].finish : 0);
    this.motion={move, type, capture, start:performance.now(), impact, duration, onImpact, onEnd, demo,
      origin:world[move.from],target:world[move.to], particles:capture ? makeParticles(type) : []};
    this.invalidate();
  }

  cancelAnimation() { this.motion=null; this.invalidate(); }

  invalidate() {
    if (this.frame) return;
    this.frame=requestAnimationFrame(now => {this.frame=0; this.draw(now);});
  }

  draw(now) {
    const {ctx,canvas,data}=this;
    if (!data) return;
    let motion=this.motion;
    const elapsed=motion ? now-motion.start : 0;
    if (motion && !motion.impacted && elapsed>=motion.impact) {
      motion.impacted=true;
      motion.onImpact?.();
    }
    if (motion && elapsed>=motion.duration) {
      this.motion=null;
      motion.onEnd?.();
      motion=null;
    }
    if (!ctx) {
      if (motion) this.invalidate();
      return;
    }
    const width=canvas.clientWidth, height=canvas.clientHeight;
    if (!width || !height) return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    if (canvas.width!==Math.round(width*dpr) || canvas.height!==Math.round(height*dpr)) {
      canvas.width=Math.round(width*dpr);
      canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    this.hits=[];
    const {yaw,pitch,zoom}=this.camera;
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const layers=this.level<0 ? [0,1,2,3,4] : [this.level];
    const scale=Math.min((width-38)/(this.level<0?9.1:7.3), (height-16)/(this.level<0?11.25:4.8))*zoom;
    const mid = height*.53;
    const levelOffset=this.level<0 ? [0,0,0] : worldCell([2,2,this.level]);
    const project=([x,y,z]) => {
      x-=levelOffset[0];y-=levelOffset[1];z-=levelOffset[2];
      const depth=z*cy+x*sy;
      return [width/2+(x*cy-z*sy)*scale,mid+(depth*sp-y*cp)*scale,depth*cp+y*sp];
    };
    const polygon = (points,fill,stroke,line=1) => {
      ctx.beginPath();
      points.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x,y));
      ctx.closePath();
      if (fill) {ctx.fillStyle=fill;ctx.fill();}
      if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();}
    };
    const edge=(a,b,color,line=1)=> {
      ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2));
      ctx.strokeStyle=color;ctx.lineWidth=line;ctx.stroke();
    };

    for (const [x,y,r,a] of stars) {
      ctx.fillStyle='rgba(166,220,198,'+a+')';
      ctx.fillRect(x*width,y*height,r,r);
    }
    const pad=[[-3.7,.11,-3.2],[3.7,.11,-3.2],[3.7,.11,3.2],[-3.7,.11,3.2]];
    const baseLevel=this.level < 0 ? 0 : this.level;
    const center=worldCell([2,2,baseLevel]);
    const floor = pad.map(([x,y,z])=>project([center[0]+x,center[1]-.45+y,center[2]+z]));
    polygon(floor,null,'#56827128');
    for (let i=-3;i<=3;i++) {
      edge(project([center[0]+i,center[1]-.34,-3.2]),project([center[0]+i,center[1]-.34,3.2]),'#56827122');
      edge(project([center[0]-3.7,center[1]-.34,i]),project([center[0]+3.7,center[1]-.34,i]),'#56827122');
    }
    if (layers.length>1) {
      ctx.setLineDash([3,6]);
      for (const [x,z] of [[-2.52,-2.52],[-2.52,2.52],[2.52,-2.52],[2.52,2.52]]) {
        const p=l => [x+(l-2)*.48,(l-2)*2.04,z];
        edge(project(p(0)),project(p(4)),'#8ce7c23b');
      }
      ctx.setLineDash([]);
    }

    const shape=(pos,r,dy=0)=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([x,z])=>project([pos[0]+x,pos[1]+dy,pos[2]+z]));
    const showKeyboard=document.activeElement===this.canvas && this.canvas.matches(':focus-visible');
    const {state, selection, targets, last, checked}=data;
    const drawPiece = (piece,pos,scalePiece=1,angle=0,alpha=1) => {
      const p=project(pos);
      ctx.save();
      ctx.globalAlpha=alpha;
      const shadow=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],scale*.48*scalePiece);
      shadow.addColorStop(0,'#050509b8');shadow.addColorStop(1,'#05050900');
      ctx.fillStyle=shadow;
      ctx.save();
      ctx.translate(p[0],p[1]);
      ctx.scale(1,.47);
      ctx.fillRect(-scale,-scale,scale*2,scale*2);
      ctx.restore();
      const a=angle+(piece<0?Math.PI:0)+.19;
      const s=Math.sin(a),c=Math.cos(a);
      const white=piece>0;
      const faces=[];
      for (const face of meshes[Math.abs(piece)]) {
        const vertices=face.vertices.map(([x,y,z])=>[pos[0]+(x*c-z*s)*scalePiece,pos[1]+y*scalePiece,pos[2]+(z*c+x*s)*scalePiece]);
        const ps=vertices.map(project);
        const cross=(a,b)=>(ps[a][0]-ps[0][0])*(ps[b][1]-ps[0][1])-(ps[a][1]-ps[0][1])*(ps[b][0]-ps[0][0]);
        let normalIndices=[1,2];
        if (Math.abs(cross(1,2))<.005 && ps.length===4) normalIndices=Math.abs(cross(1,3))>.005?[1,3]:[2,3];
        if (cross(...normalIndices)>=-.005 && !(Math.abs(piece)===BISHOP&&face.trim===2)) continue;
        const [u,v]=normalIndices.map(i=>vertices[i].map((d,j)=>d-vertices[0][j]));
        const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        const norm=Math.hypot(...n)||1;
        const diffuse=clamp((n[0]*-.49+n[1]*.77+n[2]*.40)/norm,0,1);
        const rim=clamp((n[0]*.63+n[1]*.22-n[2]*.65)/norm,0,1);
        const base= face.trim===2 ? (white?[55,53,62]:[167,143,222]) :
          face.trim===1 ? (white?[236,206,150]:[173,151,226]) :
          white?[239,232,215]:[138,116,182];
        const light=(white?.55:.48)+diffuse*(white?.54:.51)+rim*.14;
        const rgb=base.map(v=>Math.min(255,Math.round(v*light)));
        faces.push({ps,z:ps.reduce((acc,p)=>acc+p[2],0)/ps.length,fill:'rgb('+rgb.join(',')+')'});
      }
      faces.sort((a,b)=>a.z-b.z);
      for (const face of faces) polygon(face.ps,face.fill,face.fill,.47);
      ctx.restore();
      return p;
    };

    for (const level of layers) {
      const center=worldCell([2,2,level]);
      const top=shape(center,2.55);
      const low=shape(center,2.55,-.105);
      for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        polygon([top[i],top[j],low[j],low[i]],i%2?'#18302c':'#122320','#5aab8938');
      }
      polygon(top,'#253735','#70bf9988',1.05);
      const squares=[];
      for (let r=0;r<5;r++) for (let x=0;x<5;x++) {
        const index=at(x,r,level);
        squares.push({index,x,r,pos:world[index],depth:project(world[index])[2]});
      }
      squares.sort((a,b)=>a.depth-b.depth);
      for (const {index,x,r,pos} of squares) {
        const selected=index===selection;
        const hovered=index===this.hover || (showKeyboard&&index===this.focus);
        const target=targets.has(index);
        const danger=index===checked;
        const trace=last&&(last.from===index||last.to===index);
        const fill=danger?'#754343':selected?'#489575':target?'#376d5e':trace?'#486f60':hovered?'#56756b':
          (x+r+level)%2?'#243d37':'#4b695b';
        const poly=shape(pos,.49,.006);
        polygon(poly,fill,danger?'#ff9c87':selected||hovered?'#b6ffd1':target?'#75d6ac8f':'#14282291',selected?1.5:.7);
        this.hits.push({index,poly});
        if (target && !state.board[index]) {
          const [px,py]=project(pos);
          ctx.beginPath();
          ctx.ellipse(px,py,scale*.095,scale*.050,0,0,tau);
          ctx.fillStyle='#acffcb';
          ctx.fill();
        }
        if (target && state.board[index]) {
          ctx.setLineDash([3,2]);polygon(shape(pos,.41,.015),null,'#ffc48f',1.6);ctx.setLineDash([]);
        }
      }
      for (const {index,pos} of squares) {
        let piece=state.board[index];
        if (motion && elapsed<motion.impact && index===motion.move.to) piece=motion.move.capture;
        if (motion && index===motion.move.from && (elapsed<motion.impact || motion.demo)) continue;
        if (motion && index===motion.move.to && elapsed>=motion.impact && !motion.demo && elapsed<motion.impact+230) continue;
        if (!piece) continue;
        const [x,y]=drawPiece(piece,pos);
        this.hits.push({index,poly:[[x-scale*.34,y],[x-scale*.30,y-scale*.37],[x-scale*.2,y-scale*.90],
          [x+scale*.22,y-scale*.90],[x+scale*.31,y-scale*.37],[x+scale*.34,y]]});
      }
      const anchor=top.reduce((left,p)=>p[0]<left[0]?p:left);
      const lx=anchor[0]-17, ly=anchor[1]-2;
      edge([lx+8,ly],[anchor[0]-1,anchor[1]],'#83d9aa79');
      ctx.fillStyle='#9bd5b6';
      ctx.font='600 11px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('ABCDE'[level],lx,ly);
      if (layers.length===1 || level===0) {
        ctx.font='10px ui-monospace,monospace';
        for (let i=0;i<5;i++) {
          const [x,y]=project([center[0]+i-2,center[1],2.68]);ctx.fillText('abcde'[i],x,y+4);
          const [rx,ry]=project([center[0]+2.67,center[1],2-i]);ctx.fillText(String(i+1),rx+5,ry);
        }
      }
    }
    if (motion && elapsed<motion.duration) {
      const {type,move,origin,target,impact}=motion;
      const t=clamp(elapsed/impact,0,1);
      const eased=t*t*(3-2*t);
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (elapsed<=impact+230 && (!reduced || elapsed>=impact)) {
        const vault= type===KNIGHT ? 1.12 : type===QUEEN ? .65 : type===ROOK ? .17 : .37;
        const pos=origin.map((v,i)=>mix(v,target[i],eased)+(i===1&&t<1 ? Math.sin(Math.PI*t)*vault : 0));
        if (this.level<0 || [cells[move.from][2],cells[move.to][2]].includes(this.level)) {
          drawPiece(t===1&&move.promotion ? move.promotion*Math.sign(move.piece) : move.piece,pos,1,
            type===KNIGHT&&t<1 ? Math.sin(Math.PI*t)*.9 : 0);
        }
      }
      if (motion.capture && !reduced && (this.level<0 || cells[move.to][2]===this.level)) {
        const burst=(elapsed-impact)/195;
        if (burst>=0 && burst<1) {
          const knocked=target.map((v,i)=>v+(i===1?.58*burst:(target[i]-origin[i])*.16*burst));
          drawPiece(move.capture,knocked,1-burst*.72,burst*2,1-burst);
        }
        drawImpact(ctx,motion,elapsed-impact,project,scale);
      }
    }
    if (this.motion) this.invalidate();
  }
}
