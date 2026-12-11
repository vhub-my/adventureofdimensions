// Adventure of Dimensions — the hero's level aura (soft, many-coloured light; never blocks). Every hero gets a palette
// from their element(s): the native element sets the main colours, a second known element tints one accent, and an
// Awakened hero's aura turns prismatic. Colours drift slowly around the circle and over time (a gentle iridescence).
//   tier 1 Glimmer          (lv 10+)  a soft coloured bloom on the ground, a thin ring, a dashed inner ring, motes
//                                     drifting up in slow spirals and fading just above the head
//   tier 2 Starlight Sigil  (lv 25+)  the rune circle: a glyph band, border rings and two counter-turning triangles (a star)
//   tier 3 Pillar of Light  (lv 45+)  ribbons of light spiralling up around the hero over a faint pillar, an inner star
//                                     of spokes, and an elemental wisp for every element the hero knows (gradient trails)
//   tier 4 Radiant Halo     (lv 65+)  a wider sigil: lotus petals, a second glyph band turning the other way, a halo
//                                     of light above the head, more ribbons, longer trails
//   tier 5 Elemental Choir  (lv 85+)  an octagram, compass ticks, four element orbs riding the outer ring, a few faint
//                                     glyphs floating slowly round the waist, all wisps once Awakened
//   MAX    Ascended         (lv 100)  a prismatic sigil with sunburst rays and ripples, six criss-crossing ribbons,
//                                     sweeping light beams, a crown of light, coloured pulse waves rolling out over the
//                                     ground, a gently tilted ring of glyphs, and a sparkle trail when moving
// Calm by design: everything orbits slowly (no spinning near the face), sparkles twinkle gently, wisps loop below
// face height, and glyphs/motes passing between the camera and the hero dim so the hero always reads clearly.
// One LevelAura instance draws every hero's aura (yours and other players'). Phone friendly: per hero one sigil plane,
// one "light" mesh (pillar + ribbons + beams + halo + crown share one geometry), one wave plane at max, and two point
// clouds (motes/glyphs local to the hero, wisps/sparkles in world space). `low` halves most particle counts.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const ELEMS = ['earth', 'fire', 'water', 'wind'];
// four colours per element, in the order the palette cycles through them (first = the element's signature colour)
const EPAL = {
  earth: [[0.22, 1.0, 0.5], [0.15, 0.8, 0.85], [0.72, 1.0, 0.3], [1.0, 0.78, 0.25]], //   emerald, teal, spring, gold
  fire: [[1.0, 0.5, 0.1], [1.0, 0.16, 0.2], [1.0, 0.28, 0.72], [1.0, 0.85, 0.3]], //       orange, crimson, magenta, gold
  water: [[0.2, 0.8, 1.0], [0.25, 0.42, 1.0], [0.65, 0.42, 1.0], [0.4, 0.95, 1.0]], //    cyan, deep blue, violet, aqua
  wind: [[0.78, 0.55, 1.0], [0.5, 0.75, 1.0], [0.5, 1.0, 0.8], [1.0, 0.72, 0.95]], //       lilac, sky, mint, rose-silver
};
export function auraTier(level) { return level >= 100 ? 6 : level >= 85 ? 5 : level >= 65 ? 4 : level >= 45 ? 3 : level >= 25 ? 2 : level >= 10 ? 1 : 0; }
export const AURA_TIER_NAME = ['', 'Glimmer', 'Starlight Sigil', 'Pillar of Light', 'Radiant Halo', 'Elemental Choir', 'Ascended'];

// palette lookup on the CPU (same maths as the shaders' col()): x cycles through the 4 colours, prism blends a rainbow
function palAt(P, x, prism, out) {
  x = (x - Math.floor(x)) * 4; const i = x | 0, f0 = x - i, f = f0 * f0 * (3 - 2 * f0), a = i * 3, b = ((i + 1) & 3) * 3;
  for (let c = 0; c < 3; c++) {
    const v = P[a + c] + (P[b + c] - P[a + c]) * f, r = 0.55 + 0.45 * Math.cos(TAU * (x / 4 + c * 0.333));
    out[c] = v + (r - v) * prism;
  }
  return out;
}

// sprite atlas: 4 x 2 cells of 128 px. 0 soft dot, 1 four-point sparkle, 2..7 rune glyphs (original shapes)
let atlasTex = null;
function atlas() {
  if (atlasTex) return atlasTex;
  const C = 128, cv = document.createElement('canvas'); cv.width = C * 4; cv.height = C * 2; const g = cv.getContext('2d');
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2); fn(); g.restore(); };
  cell(0, () => { const r = g.createRadialGradient(0, 0, 0, 0, 0, C / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,.8)'); r.addColorStop(0.55, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-C / 2, -C / 2, C, C); });
  cell(1, () => {
    const r = g.createRadialGradient(0, 0, 0, 0, 0, C * 0.3); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-C / 2, -C / 2, C, C);
    g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(0, -C * 0.47); g.quadraticCurveTo(C * 0.035, -C * 0.06, C * 0.12, 0); g.lineTo(-C * 0.12, 0); g.quadraticCurveTo(-C * 0.035, -C * 0.06, 0, -C * 0.47); g.fill(); g.restore(); }
  });
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 14;
  const S = C * 0.32, line = (pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S))); if (close) g.closePath(); g.stroke(); };
  const circ = (x, y, r, fill) => { g.beginPath(); g.arc(x * S, y * S, r * S, 0, TAU); fill ? g.fill() : g.stroke(); };
  cell(2, () => { circ(0, 0.15, 0.62); line([[0, -1], [0, 1]]); circ(0, -0.95, 0.14, true); }); //                   eye with stem
  cell(3, () => { line([[0, -1], [0.92, 0.65], [-0.92, 0.65]], true); circ(0, 0.15, 0.16, true); line([[0, 0.65], [0, 1]]); }); // triangle seed
  cell(4, () => { line([[0, -1], [0.75, 0], [0, 1], [-0.75, 0]], true); line([[-0.38, -0.5], [0.38, 0.5]]); line([[0.38, -0.5], [-0.38, 0.5]]); }); // diamond cross
  cell(5, () => { g.beginPath(); g.arc(0, 0, 0.75 * S, -1.2, 1.2 + Math.PI, false); g.stroke(); line([[-0.1, -1], [-0.1, 1]]); line([[-0.6, 0.35], [0.4, 0.35]]); }); // moon arc
  cell(6, () => { line([[0, 1], [0, -1]]); line([[-0.7, -0.5], [0, -1], [0.7, -0.5]]); line([[-0.7, 0.1], [0, -0.35], [0.7, 0.1]]); circ(0, 0.8, 0.12, true); }); // rising arrow
  cell(7, () => { circ(0, 0, 0.9); circ(0, 0, 0.42); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; line([[Math.cos(a) * 0.42, Math.sin(a) * 0.42], [Math.cos(a) * 0.9, Math.sin(a) * 0.9]]); } }); // wheel
  atlasTex = new THREE.CanvasTexture(cv); atlasTex.generateMipmaps = false; atlasTex.minFilter = THREE.LinearFilter; return atlasTex;
}

// Blending: the aura only ever ADDS light, so nothing in it can come out darker than what is behind it (a black or
// transparent texel adds nothing). Every shader writes premultiplied colour clamped to 0..1, alpha is ignored.
//   glowBlend   additive (src + dst): ground sigil, waves and point sprites, so they still read on bright sand
//   screenBlend screen (src + dst * (1 - src)): the upright lights (pillar, ribbons, beams, halo) that stand against
//               the sky and in front of the hero; eases towards white instead of clipping, so the hero stays readable
// (It used to be One / OneMinusSrcAlpha with alpha not tied to colour: a 4-point sparkle whose colour had faded out
// near the top of its rise still multiplied the sky behind it by 0.55, so by day the sparkles above the head were
// drawn as dark stars.)
const glowBlend = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const screenBlend = { ...glowBlend, blendDst: THREE.OneMinusSrcColorFactor };
const PAL_GLSL = `uniform vec3 c0, c1, c2, c3; uniform float uPrism;
  vec3 pal(float x){ x=fract(x)*4.; float f=fract(x); f=f*f*(3.-2.*f); return x<1.?mix(c0,c1,f):x<2.?mix(c1,c2,f):x<3.?mix(c2,c3,f):mix(c3,c0,f); }
  vec3 col(float x, float pr){ return mix(pal(x), .55+.45*cos(6.2832*(fract(x)+vec3(0.,.333,.667))), pr); }
  float ring(float d,float r,float w){ return smoothstep(w,0.,abs(d-r)); }`;
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const shader = (vs, frag, uniforms, blend = glowBlend) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...blend, side: THREE.DoubleSide, fog: false, uniforms, vertexShader: vs, fragmentShader: frag });

// the ground sigil, drawn in world units (uR = half size). uTier switches layers on; uPrism blends in a rainbow
const SIGIL = `uniform float t, uK, uTier, uR; uniform vec3 o0, o1, o2, o3; varying vec2 vUv; ${PAL_GLSL}
  float poly(float d,float a,float n,float r,float w){ float s=6.2832/n; return smoothstep(w,0.,abs(d*cos(mod(a,s)-s*.5)-r*cos(s*.5))); }
  float glyphs(float d,float a,float r1,float r2,float n,float seed){
    float x=fract(a/6.2832)*n, id=floor(x); vec2 q=vec2(fract(x)-.5,(d-r1)/(r2-r1)-.5); if(abs(q.y)>.5) return 0.;
    float h=fract(sin(id*12.9898+seed)*43758.5453), h2=fract(h*7.13), w=.13;
    float v=smoothstep(w,0.,abs(q.x))*step(abs(q.y),.36);
    v=max(v, step(.45,h)*smoothstep(w,0.,abs(q.y-.12*sign(h2-.5)))*step(abs(q.x),.28));
    v=max(v, step(h2,.45)*smoothstep(w,0.,abs(abs(q.x)-(q.y+.36)*.4))*step(abs(q.y),.36));
    v=max(v, step(.72,h2)*smoothstep(.13,.06,length(q-vec2(0.,-.34))));
    return v*step(.12,h+h2*.3); }
  void main(){ vec2 p=(vUv*2.-1.)*uR; float d=length(p), a=atan(p.y,p.x+1e-5), A=a/6.2832;
    float T2=step(1.5,uTier), T3=step(2.5,uTier), T4=step(3.5,uTier), T5=step(4.5,uTier), T6=step(5.5,uTier);
    float pr=uPrism*smoothstep(.3,1.4,d), bre=.85+.15*sin(t*1.7);
    float rip=T6*smoothstep(.16,0.,abs(d-fract(t*.45)*uR))*(1.-fract(t*.45));
    vec3 acc=vec3(0.); float k;
    // soft coloured bloom (an iridescent swirl that slowly turns)
    k=pow(smoothstep(1.25,0.,d),1.3)*(.42+.08*sin(t*1.3)); acc+=col(d*.45-t*.04+.12*sin(a*2.+t*.6)+A,pr*.5)*k;
    // tier 1: the thin ring and a dashed inner ring
    k=ring(d,.98,.022)*(.75+.25*T2); acc+=col(A+t*.07,pr)*k;
    k=ring(d,.62,.018)*smoothstep(.25,.5,abs(fract((a+t*.5)*2.546)-.5)*2.)*.7; acc+=col(A*2.-t*.05+.3,pr)*k;
    // tier 2: glyph band between border rings, two counter-turning triangles
    k=T2*(ring(d,1.32,.016)+ring(d,1.25,.01)*.7+glyphs(d,a+t*.22,1.03,1.21,22.,1.)*.95); acc+=col(A-t*.06+.5,pr)*k;
    k=T2*(poly(d,a+t*.12,3.,.98,.016)+poly(d,a-t*.12+1.0472,3.,.98,.016))*.8; acc+=col(A+d*.3+t*.05+.25,pr)*k;
    // tier 3: inner star of spokes inside a small ring
    k=T3*(smoothstep(.016,0.,abs(sin((a-t*.3)*6.))*d)*step(.2,d)*step(d,.46)*.6+ring(d,.2,.014)*.8+ring(d,.46,.01)*.5); acc+=col(d+t*.08+.6,pr)*k;
    // tier 4: lotus petals, a second glyph band turning the other way, outer rings
    k=T4*smoothstep(.02,0.,abs(d-(1.3+.15*abs(cos(a*6.+t*.08)))))*.75; acc+=col(A*2.+t*.06+.75,pr)*k;
    k=T4*(ring(d,1.48,.012)*.8+glyphs(d,a-t*.16,1.52,1.7,30.,7.)*.9+ring(d,1.74,.015)); acc+=col(-A+t*.05+.1,pr)*k;
    // tier 5: octagram, compass ticks, four element orbs riding the outer ring
    k=T5*(poly(d,a-t*.07,4.,1.46,.012)+poly(d,a-t*.07+.7854,4.,1.46,.012))*.55; acc+=col(A*4.+t*.1,pr)*k;
    k=T5*smoothstep(.3,.08,abs(fract(a*11.46+.5)-.5))*step(1.8,d)*step(d,1.88)*.6; acc+=col(A+.4,pr)*k;
    for(int i=0;i<4;i++){ float an=t*.3+float(i)*1.5708; vec2 o=vec2(cos(an),sin(an))*1.74; float g=smoothstep(.15,0.,length(p-o)); vec3 oc=i==0?o0:i==1?o1:i==2?o2:o3; acc+=T5*(mix(oc,vec3(1.),.3*g))*g*1.5; }
    // max: sunburst rays past the rim, ripples running outwards
    k=T6*pow(max(0.,cos(a*24.+sin(t*.7)*2.)),18.)*smoothstep(2.4,1.95,d)*step(1.92,d)*(.6+.4*sin(t*1.1+a*5.)); acc+=col(A*3.+t*.1,pr)*k;
    acc*=bre*(1.+rip*1.3); acc+=col(d*.5-t*.2,pr)*rip*.5;
    acc*=uK*smoothstep(uR,uR*.9,d);
    gl_FragColor=vec4(clamp(acc,0.,1.),1.); }`;

// one mesh for every upright light: kind 0 ribbon, 1 pillar, 2 beams (max), 3 crown (max), 4 halo disc
const LIGHT_VS = `attribute vec4 aK; uniform float t; varying vec2 vUv; varying vec4 vK;
  void main(){ vUv=uv; vK=aK; vec3 p=position; float sp=aK.x<.5?.3:aK.x<1.5?.08:aK.x<2.5?.12:.2, an=t*sp*aK.z, c=cos(an), s=sin(an);
    p.xz=mat2(c,-s,s,c)*p.xz; if(aK.x>2.5) p.y+=sin(t*1.2)*.03; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const LIGHT = `uniform float t, uK; varying vec2 vUv; varying vec4 vK; ${PAL_GLSL}
  void main(){ float kind=vK.x, id=vK.y, u=vUv.x, v=vUv.y, k=0.; vec3 c;
    if(kind<.5){ float x=abs(v*2.-1.), soft=smoothstep(1.,.15,x), core=smoothstep(.35,0.,x);
      float flow=.25+.75*pow(.5+.5*sin((u*4.-t*1.1+id*.9)*3.1416),3.);
      k=(soft*.4+core*.5)*flow*smoothstep(0.,.1,u)*smoothstep(1.,.5,u); c=mix(col(u*.9+id*.23-t*.05,uPrism),vec3(1.),core*flow*.3); }
    else if(kind<1.5){ float st=pow(max(0.,sin(u*6.2832*9.+t*.4)),16.)*(.5+.5*sin(v*9.-t*2.5+u*31.4));
      k=(pow(1.-v,2.2)*.13+st*pow(1.-v,1.3)*.2)*smoothstep(0.,.05,v); c=col(u*2.+v*.4-t*.04,uPrism*.6); }
    else if(kind<2.5){ float b=pow(max(0.,sin(u*6.2832*4.+t*.8)),26.)+pow(max(0.,sin(u*6.2832*6.-t*1.2)),34.)*.7;
      k=b*pow(1.-v,1.6)*smoothstep(0.,.08,v)*.3; c=col(u*4.+t*.08,uPrism); }
    else if(kind<3.5){ float prof=1.-abs(fract(u*8.)-.5)*2.; prof=.35+.65*prof*prof;
      k=smoothstep(.09,0.,abs(v-prof))*1.1+smoothstep(prof,prof-.25,v)*.3+smoothstep(.14,0.,v)*.7; k*=smoothstep(1.,.9,v);
      c=mix(col(u*2.+t*.1,uPrism),vec3(1.),.2); }
    else { vec2 p=vUv*2.-1.; float d=length(p), a=atan(p.y,p.x+1e-5);
      k=smoothstep(.07,0.,abs(d-.66))*.95+smoothstep(.025,0.,abs(d-.78))*.5+smoothstep(.5,.66,d)*smoothstep(.95,.66,d)*.25;
      k+=smoothstep(.05,0.,abs(d-.66))*pow(max(0.,sin(a*6.-t*1.2)),8.)*.6; c=col(a/6.2832+t*.12,uPrism); }
    k*=uK; gl_FragColor=vec4(clamp(c*k,0.,1.),1.); }`;

// pulse waves (max): three rings in different palette colours rolling outwards
const WAVE = `uniform float t, uK; varying vec2 vUv; ${PAL_GLSL}
  void main(){ vec2 p=vUv*2.-1.; float d=length(p), a=atan(p.y,p.x+1e-5); vec3 acc=vec3(0.);
    for(int i=0;i<3;i++){ float ph=fract(t/3.6+float(i)/3.), r=.12+ph*.88; float w=.025+ph*.05;
      float k=smoothstep(w,0.,abs(d-r))*pow(1.-ph,1.4)*(.7+.3*sin(a*18.-t*2.+float(i)*2.)); acc+=col(float(i)*.33+a/6.2832+t*.05,uPrism)*k; }
    acc*=uK*step(d,1.); gl_FragColor=vec4(clamp(acc,0.,1.),1.); }`;

// point sprites from the atlas. uFront (local clouds only): sprites passing between the camera and the hero dim, glyphs
// most, so the hero is never hidden behind the aura. Output is premultiplied colour for the screen blend: a texel's
// alpha scales the colour, so transparent corners add nothing and a faded sprite simply vanishes.
function points(N, front = 0) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), spr = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('spr', new THREE.BufferAttribute(spr, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...glowBlend, fog: false, uniforms: { map: { value: atlas() }, px: { value: 400 }, uFront: { value: front } },
    vertexShader: `attribute float size, spr; attribute vec3 color; varying vec3 vC; varying float vS; uniform float px, uFront;
      void main(){ vS=spr; vec4 mv=modelViewMatrix*vec4(position,1.); float zo=(modelViewMatrix*vec4(0.,position.y,0.,1.)).z;
        float fr=uFront*clamp((mv.z-zo)/1.1,0.,1.)*(spr>1.5?.7:.4); vC=max(color,vec3(0.))*(1.-fr);
        gl_PointSize=size*px/max(.5,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vS; void main(){ vec2 pc=clamp(vec2(gl_PointCoord.x,1.-gl_PointCoord.y),.01,.99); vec2 uv=(vec2(mod(vS,4.),1.-floor(vS/4.))+pc)/vec2(4.,2.); float a=texture2D(map,uv).a; gl_FragColor=vec4(min(vC*a,vec3(1.)),1.); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.N = N; p.pos = pos; p.col = col; p.size = size; p.spr = spr;
  p.flush = () => { g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = g.attributes.spr.needsUpdate = true; };
  return p;
}
const rnd = (a, b) => a + Math.random() * (b - a);

// builds the single "light" geometry: quad strips tagged with aK = (kind, index, spin direction, 0)
function lightGeo(tier, h) {
  const P = [], UV = [], K = [], I = []; let base = 0; const max = tier >= 6;
  const strip = (nu, kind, idx, dir, fn) => {
    for (let i = 0; i <= nu; i++) { const u = i / nu; for (let j = 0; j < 2; j++) { const q = fn(u, j); P.push(q[0], q[1], q[2]); UV.push(u, j); K.push(kind, idx, dir, 0); } }
    for (let i = 0; i < nu; i++) { const a = base + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    base += (nu + 1) * 2;
  };
  const H = 3.0 + (tier - 3) * 0.4, PH = 3.6 + (tier - 3) * 0.3; // ribbon height, pillar height
  strip(32, 1, 0, 1, (u, j) => { const r = 0.6 - 0.08 * j, a = u * TAU; return [Math.cos(a) * r, j * PH, Math.sin(a) * r]; });
  const nR = [0, 0, 0, 2, 3, 4, 6][tier], turns = max ? 1.1 : 1.3, w = max ? 0.2 : 0.17;
  for (let i = 0; i < nR; i++) {
    const dir = max && (i & 1) ? -1 : 1, a0 = (i / nR) * TAU;
    strip(56, 0, i, dir, (u, j) => { const a = a0 + dir * u * turns * TAU, r = 0.92 - 0.38 * u; return [Math.cos(a) * r, 0.05 + u * H + (j - 0.5) * w * (1 - 0.4 * u), Math.sin(a) * r]; });
  }
  if (max) strip(48, 2, 0, 1, (u, j) => { const r = 1.3 + 0.6 * j, a = u * TAU; return [Math.cos(a) * r, j * 6.5, Math.sin(a) * r]; });
  if (max) strip(32, 3, 0, 1, (u, j) => { const a = u * TAU, r = 0.3 + 0.04 * j; return [Math.cos(a) * r, h + 0.14 + j * 0.3, Math.sin(a) * r]; });
  if (tier >= 4) { const s = max ? 0.62 : 0.52, y = h + (max ? 0.34 : 0.3); strip(1, 4, 0, 1, (u, j) => [(u - 0.5) * 2 * s, y, (j - 0.5) * 2 * s]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I);
  return g;
}

const tmp = [0, 0, 0];
class HeroAura {
  constructor(scene, low) { this.scene = scene; this.low = low; this.key = ''; this.parts = []; this.t = Math.random() * 10; }
  build(tier, elems, h, awakened) {
    this.dispose();
    const S = this.scene, low = this.low, max = tier >= 6, k = [0, 1.0, 1.1, 1.15, 1.2, 1.22, 1.28][tier];
    const main = elems[0] || 'earth', ep = EPAL[main];
    // palette: the native element's four colours (other known elements show as wisps and as the tier-5 orbs);
    // Awakened heroes blend in a prismatic rainbow, a lv-100 hero gets a hint of it on the outer rim
    const pc = ep.map((c) => c.slice());
    this.PAL = new Float32Array(pc.flat()); this.prism = awakened ? (max ? 0.45 : 0.3) : max ? 0.15 : 0;
    const orb = (i) => new THREE.Color(...(EPAL[elems[i % Math.max(1, elems.length)]] || ep)[0]);
    this.h = h; this.tier = tier; this.U = [];
    const PU = () => ({ c0: { value: new THREE.Color(...pc[0]) }, c1: { value: new THREE.Color(...pc[1]) }, c2: { value: new THREE.Color(...pc[2]) }, c3: { value: new THREE.Color(...pc[3]) }, uPrism: { value: this.prism }, t: { value: 0 } });
    const mk = (geo, mat, y = 0, flat = false) => { const m = new THREE.Mesh(geo, mat); if (flat) m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 3; m.frustumCulled = false; this.group.add(m); this.U.push(mat.uniforms); return m; };
    this.group = new THREE.Group(); S.add(this.group); this.parts.push(this.group);
    const R = [0, 1.1, 1.4, 1.4, 1.9, 1.98, 2.4][tier];
    mk(new THREE.PlaneGeometry(R * 2, R * 2), shader(VS, SIGIL, { ...PU(), uK: { value: k }, uTier: { value: tier }, uR: { value: R }, o0: { value: orb(0) }, o1: { value: orb(1) }, o2: { value: orb(2) }, o3: { value: orb(3) } }), 0.04, true);
    if (tier >= 3) mk(lightGeo(tier, h), shader(LIGHT_VS, LIGHT, { ...PU(), uK: { value: 1.05 + 0.08 * (tier - 3) } }, screenBlend));
    if (max) mk(new THREE.PlaneGeometry(9, 9), shader(VS, WAVE, { ...PU(), uK: { value: 0.9 } }), 0.06, true);
    // motes drifting up in slow, wide spirals (and, from tier 5, a few floating glyphs at waist height), local to the hero
    const nM = Math.ceil([0, 12, 18, 22, 26, 30, 36][tier] * (low ? 0.55 : 1)), nG = tier >= 6 ? (low ? 6 : 8) : tier >= 5 ? (low ? 4 : 6) : 0;
    this.motes = points(nM + nG, 1); this.motes.nM = nM; this.group.add(this.motes);
    this.top = h + 0.35 + tier * 0.1; // motes fade out just above the head
    this.ms = []; for (let i = 0; i < nM; i++) this.ms.push({ a: rnd(0, TAU), r: rnd(0.55, tier >= 4 ? 1.45 : 1.15), y: rnd(0, this.top), v: rnd(0.22, 0.45), w: rnd(0.1, 0.26) * (i & 1 ? 1 : -1), ph: rnd(0, TAU), c: Math.random(), spark: Math.random() < 0.2 });
    for (let i = 0; i < nG; i++) this.motes.spr[nM + i] = 2 + (i % 6);
    for (let i = 0; i < nM; i++) this.motes.spr[i] = this.ms[i].spark ? 1 : 0;
    // wisps with gradient trails (world space, so trails stream behind a moving hero) + max-level sparkle trail
    const nW = tier >= 5 ? Math.min(4, elems.length) : tier >= 3 ? Math.max(1, Math.min(elems.length, tier - 2)) : 0;
    this.wEl = elems.slice(0, nW).map((e) => new Float32Array((EPAL[e] || EPAL.earth).flat()));
    this.TR = Math.ceil((max ? 30 : tier >= 4 ? 24 : 18) * (low ? 0.6 : 1)); // trail samples, one every 1/30 s
    this.hist = this.wEl.map(() => new Float32Array(this.TR * 3)); this.hi = 0; this.fresh = true; this.acc = 0;
    this.nSpark = max ? (low ? 24 : 44) : 0;
    const trailN = this.wEl.length * (this.TR + 1) + this.nSpark;
    this.trail = trailN ? points(trailN) : null; if (this.trail) { S.add(this.trail); this.parts.push(this.trail); }
    if (this.trail) { let j = 0; for (let w = 0; w < this.wEl.length; w++) { this.trail.spr[j++] = 1; j += this.TR; } for (let s = 0; s < this.nSpark; s++) this.trail.spr[j++] = 1; }
    this.spark = max ? Array.from({ length: this.nSpark }, () => ({ life: 0, x: 0, y: 0, z: 0, c: 0 })) : null; this.sparkI = 0; this.hasLp = false; this.lpx = 0; this.lpz = 0;
  }
  dispose() {
    for (const o of this.parts) { o.parent && o.parent.remove(o); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    this.parts = []; this.group = null; this.trail = null;
  }
  update(dt, obj, px) {
    const t = (this.t += dt), tier = this.tier, max = tier >= 6, h = this.h, g = this.group, PAL = this.PAL, pr = this.prism;
    obj.getWorldPosition(g.position);
    for (let i = 0; i < this.U.length; i++) this.U[i].t.value = t;
    // motes: drift up in slow spirals, fade in at the feet and out just above the head (colour and size together, so
    // a fading mote simply vanishes), twinkle gently and drift through the palette
    const M = this.motes, nM = M.nM, top = this.top; M.material.uniforms.px.value = px;
    for (let i = 0; i < nM; i++) {
      const s = this.ms[i]; s.y += s.v * dt; if (s.y > top) { s.y = 0; s.a = rnd(0, TAU); s.c = Math.random(); }
      const u = s.y / top, tw = 0.5 + 0.5 * Math.sin(t * 2.2 + s.ph), f = Math.min(1, u * 5) * (1 - u) * (1 - u) * (tier === 1 ? 0.75 : 1);
      const a = s.a + t * s.w, r = s.r * (1 - 0.3 * u) + 0.05 * Math.sin(t * 0.9 + s.ph);
      M.pos[i * 3] = Math.cos(a) * r; M.pos[i * 3 + 1] = s.y; M.pos[i * 3 + 2] = Math.sin(a) * r;
      palAt(PAL, s.c + t * 0.05 + u * 0.3, pr, tmp); const b = (0.65 + 0.6 * tw) * f;
      M.col[i * 3] = (tmp[0] * 0.75 + 0.25) * b; M.col[i * 3 + 1] = (tmp[1] * 0.75 + 0.25) * b; M.col[i * 3 + 2] = (tmp[2] * 0.75 + 0.25) * b;
      M.size[i] = (s.spark ? 0.15 + 0.07 * tw : 0.1 + 0.05 * tw) * (max ? 1.1 : 1) * (0.5 + 0.5 * Math.min(1, f * 2.5));
    }
    for (let i = nM; i < M.N; i++) { // a few glyphs floating slowly round the waist (a gently tilted ring at max)
      const q = i - nM, n = M.N - nM, a = (q / n) * TAU + t * (max ? 0.1 : 0.13), R = max ? 1.6 : 1.45;
      const y = h * 0.4 + (max ? 0.16 * Math.sin(a + 0.6) : 0) + 0.05 * Math.sin(t * 0.8 + q * 1.3);
      M.pos[i * 3] = Math.cos(a) * R; M.pos[i * 3 + 1] = y; M.pos[i * 3 + 2] = Math.sin(a) * R;
      const pu = (0.5 + 0.15 * Math.sin(t * 0.9 + q * 1.7)) * (max ? 0.85 : 0.75); palAt(PAL, q / n + t * 0.04, pr, tmp);
      M.col[i * 3] = tmp[0] * pu; M.col[i * 3 + 1] = tmp[1] * pu; M.col[i * 3 + 2] = tmp[2] * pu; M.size[i] = max ? 0.3 : 0.26;
    }
    M.flush();
    if (!this.trail) return;
    // wisps: each traces a tilted, wobbling loop; head is a white-hot sparkle, trail fades from the element's
    // signature colour through its accents
    const T = this.trail, P = g.position, TR = this.TR, n = this.wEl.length; T.material.uniforms.px.value = px; let j = 0;
    // slow, graceful loops below face height; the trail keeps one sample every 1/30 s so its length doesn't depend on fps
    const speed = max ? 0.85 : 0.7; this.acc += dt; if (this.acc >= 1 / 30) { this.acc = Math.min(this.acc - 1 / 30, 0.1); this.hi = (this.hi + 1) % TR; }
    const hi = this.hi;
    for (let w = 0; w < n; w++) {
      const a = t * speed + (w * TAU) / n, r = 1.0 + 0.12 * Math.sin(a * 2 + w), y = h * 0.42 + h * 0.2 * Math.sin(a + w * 1.9) + 0.06 * Math.sin(t * 0.9 + w);
      const hs = this.hist[w], x = P.x + Math.cos(a) * r, yy = P.y + y, z = P.z + Math.sin(a) * r;
      if (this.fresh) for (let q = 0; q < TR; q++) { hs[q * 3] = x; hs[q * 3 + 1] = yy; hs[q * 3 + 2] = z; }
      hs[hi * 3] = x; hs[hi * 3 + 1] = yy; hs[hi * 3 + 2] = z;
      const E = this.wEl[w], hb = tier >= 4 ? 1.3 : 1.15; palAt(E, 0, 0, tmp);
      T.pos[j * 3] = x; T.pos[j * 3 + 1] = yy; T.pos[j * 3 + 2] = z; // head sparkle
      T.col[j * 3] = (tmp[0] * 0.7 + 0.3) * hb; T.col[j * 3 + 1] = (tmp[1] * 0.7 + 0.3) * hb; T.col[j * 3 + 2] = (tmp[2] * 0.7 + 0.3) * hb;
      T.size[j] = (max ? 0.55 : 0.48) * (0.9 + 0.1 * Math.sin(t * 2.5 + w)); j++;
      for (let k = 0; k < TR; k++, j++) {
        const q = ((hi - k + TR) % TR) * 3, f = 1 - k / TR; palAt(E, (k / TR) * 0.7 + 0.02, 0, tmp); const b = (k < 2 ? 1.1 : 0.9) * f;
        T.pos[j * 3] = hs[q]; T.pos[j * 3 + 1] = hs[q + 1]; T.pos[j * 3 + 2] = hs[q + 2];
        T.col[j * 3] = tmp[0] * b; T.col[j * 3 + 1] = tmp[1] * b; T.col[j * 3 + 2] = tmp[2] * b; T.size[j] = k < 2 ? 0.34 : 0.28 * f + 0.04;
      }
    }
    this.fresh = false;
    if (this.spark) { // sparkles left behind while moving, in every palette colour
      const moved = this.hasLp ? Math.hypot(P.x - this.lpx, P.z - this.lpz) : 0; this.hasLp = true; this.lpx = P.x; this.lpz = P.z;
      if (moved > 0.02 && moved < 3) for (let e = this.low ? 1 : 2; e-- > 0;) { const s = this.spark[this.sparkI++ % this.nSpark]; s.life = 1; s.x = P.x + rnd(-0.5, 0.5); s.y = P.y + rnd(0.1, 1.5); s.z = P.z + rnd(-0.5, 0.5); s.c = Math.random(); }
      for (let i = 0; i < this.nSpark; i++, j++) {
        const s = this.spark[i]; if (s.life > 0) { s.life -= dt * 1.1; s.y += dt * 0.5; }
        const f = Math.max(0, s.life); palAt(PAL, s.c, pr, tmp);
        T.pos[j * 3] = s.x; T.pos[j * 3 + 1] = f > 0 ? s.y : -999; T.pos[j * 3 + 2] = s.z;
        T.col[j * 3] = (tmp[0] * 0.8 + 0.2) * f * 1.5; T.col[j * 3 + 1] = (tmp[1] * 0.8 + 0.2) * f * 1.5; T.col[j * 3 + 2] = (tmp[2] * 0.8 + 0.2) * f * 1.5; T.size[j] = 0.26 * f;
      }
    }
    T.flush();
  }
}

export class LevelAura {
  constructor(scene, { low = false } = {}) { this.scene = scene; this.low = low; this.map = new Map(); }
  // obj = the hero's model, level, elems = elements known (array of names, first = the hero's native element),
  // awakened = all four trials passed
  set(id, obj, level, elems, awakened) {
    let a = this.map.get(id);
    const tier = obj ? auraTier(level) : 0;
    let el = (elems || []).filter((e) => EPAL[e]);
    if (awakened) el = el.concat(ELEMS.filter((e) => !el.includes(e)));
    const key = `${tier}|${el.join(',')}|${awakened ? 1 : 0}|${obj ? obj.uuid : ''}`;
    if (!tier) { if (a) { a.dispose(); this.map.delete(id); } return; }
    if (!a) { a = new HeroAura(this.scene, this.low); this.map.set(id, a); }
    a.obj = obj;
    if (a.key !== key) { a.key = key; a.build(tier, el, (obj.userData && obj.userData.h) || 1.8, !!awakened); }
  }
  forget(id) { const a = this.map.get(id); if (a) { a.dispose(); this.map.delete(id); } }
  update(dt, renderer) {
    const px = renderer ? renderer.domElement.height * 0.5 : 400;
    for (const [id, a] of this.map) {
      if (!a.obj || !a.obj.parent) { a.dispose(); this.map.delete(id); continue; }
      a.group.visible = a.obj.visible !== false; if (a.trail) a.trail.visible = a.group.visible;
      if (a.group.visible) a.update(dt, a.obj, px);
    }
  }
}
