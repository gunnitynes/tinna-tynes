/* The stage: a WebGL follow-spot cutting through haze, dust drifting in the beam,
   a pool of light where it lands, and a dim accent-coloured side wash.
   window.Stage.start(canvas) → { aim(x,y) (0..1 screen), accent(hex), on(bool), intensity(v) } */
(function () {
  const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
  const FRAG = `
precision highp float;
uniform vec2 R; uniform float T; uniform vec2 L; uniform vec3 A; uniform float I; uniform float W;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
float beam(vec2 q, vec2 src, vec2 tgt, float spread){
  vec2 d = normalize(tgt-src); vec2 v = q-src; float t = dot(v,d);
  float r = length(v - d*t); float w = spread * max(t, 0.) + .004;
  float edge = smoothstep(w, w*.55, r);
  float len = length(tgt-src);
  return edge * smoothstep(0., .25, t) * smoothstep(len*1.25, len*.85, t);
}
void main(){
  vec2 uv = gl_FragCoord.xy / R; float asp = R.x/R.y;
  vec2 q = vec2(uv.x*asp, uv.y);
  vec2 tgt = vec2(L.x*asp, 1.-L.y);
  vec2 src = vec2(mix(asp*.5, tgt.x, .55), 1.35);
  float haze = fbm(q*2.2 + vec2(T*.03, -T*.05)) * .65 + fbm(q*6. - vec2(T*.07, T*.02)) * .35;
  float b = beam(q, src, tgt, .19 * W);
  vec3 warm = vec3(1., .86, .68);
  vec3 col = warm * b * (.18 + .55*haze);
  // the pool where the light lands
  vec2 pd = (q - tgt) * vec2(1., 1.9);
  float pool = exp(-dot(pd,pd) * 9. / (W*W));
  col += warm * pool * .22;
  // dust: sparse motes drifting up, only visible inside the beam
  vec2 g = q * vec2(70., 70.) + vec2(0., -T*1.2);
  vec2 cell = floor(g); vec2 f = fract(g) - .5;
  float rnd = h(cell);
  vec2 off = vec2(sin(T*.7 + rnd*40.)*.25, cos(T*.5 + rnd*20.)*.25);
  float mote = smoothstep(.09, .0, length(f - off)) * step(.93, rnd);
  col += warm * mote * b * 1.6;
  // side wash in the accent colour from the lower left, breathing
  vec2 sq = q - vec2(-.2, -.1);
  float wash = exp(-dot(sq,sq) * 1.6) * (.55 + .45*sin(T*.25));
  col += A * wash * .16 * (.6 + .4*haze);
  // stage floor horizon
  float floorL = smoothstep(.0, .22, uv.y) * smoothstep(.36, .22, uv.y);
  col += warm * floorL * pool * .25;
  // vignette + intensity
  float vig = smoothstep(1.25, .25, length((uv-.5)*vec2(asp*.8,1.)));
  col *= vig * I;
  col += (h(gl_FragCoord.xy + T) - .5) * .012;
  gl_FragColor = vec4(col, 1.);
}`;

  function hex(c) { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const v = m ? parseInt(m[1], 16) : 0xff5a36; return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; }

  function start(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['R', 'T', 'L', 'A', 'I', 'W'].forEach(k => U[k] = gl.getUniformLocation(pr, k));

    const st = { x: .5, y: .45, tx: .5, ty: .45, acc: hex('#ff5a36'), on: true, vis: true, I: 0, Ti: 1, W: 1, last: performance.now(), idle: 0 };
    let dpr = 1;
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5) * (innerWidth > 1600 ? .75 : 1);
      canvas.width = Math.round(innerWidth * dpr * .6); canvas.height = Math.round(innerHeight * dpr * .6);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    size(); addEventListener('resize', size);
    const t0 = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      if (!st.on || !st.vis) return;
      const dt = Math.min(.05, (now - st.last) / 1000); st.last = now;
      st.idle += dt;
      if (st.idle > 3.5) { // nobody aiming: the operator lets the spot wander
        const t = now / 1000;
        st.tx = .5 + Math.sin(t * .23) * .26 + Math.sin(t * .61) * .06;
        st.ty = .46 + Math.sin(t * .31) * .12;
      }
      const k = 1 - Math.exp(-dt * 3.2);
      st.x += (st.tx - st.x) * k; st.y += (st.ty - st.y) * k;
      st.I += (st.Ti - st.I) * (1 - Math.exp(-dt * 1.4));
      gl.uniform2f(U.R, canvas.width, canvas.height);
      gl.uniform1f(U.T, (now - t0) / 1000);
      gl.uniform2f(U.L, st.x, st.y);
      gl.uniform3f(U.A, st.acc[0], st.acc[1], st.acc[2]);
      gl.uniform1f(U.I, st.I);
      gl.uniform1f(U.W, st.W);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (st.onMove) st.onMove(st.x, st.y);
    }
    requestAnimationFrame(frame);
    return {
      aim(x, y) { st.tx = x; st.ty = y; st.idle = 0; },
      accent(c) { st.acc = hex(c); },
      on(v) { st.on = v; canvas.style.display = v ? '' : 'none'; },
      visible(v) { st.vis = v; },
      intensity(v) { st.Ti = v; },
      width(v) { st.W = v; },
      follow(fn) { st.onMove = fn; },
    };
  }
  window.Stage = { start };
})();
