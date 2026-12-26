import React, { useEffect, useRef } from 'react';

export const SCENES = [
  { id: 'aurora', name: 'Aurora pixels', for: 'Chill, ambient' },
  { id: 'prism', name: 'Prism dots', for: 'Pop, dance' },
  { id: 'violet', name: 'Violet grain', for: 'Romantic, lo-fi' },
  { id: 'silver', name: 'Silver waves', for: 'Jazz, soul' },
  { id: 'chrome', name: 'Liquid chrome', for: 'Hip hop, R&B' },
  { id: 'mono', name: 'Mono mesh', for: 'Focus, classical' },
  { id: 'monsoon', name: 'Monsoon', for: 'Sad, rainy day' },
  { id: 'ember', name: 'Ember pulse', for: 'Workout, EDM' },
  { id: 'moths', name: 'Moonlight moths', for: 'Dreamy, late night' },
  { id: 'star', name: 'Crimson star', for: 'Alt, indie' },
];

const MOODS = {
  chill: 'aurora',
  ambient: 'aurora',
  dance: 'prism',
  pop: 'prism',
  romantic: 'violet',
  'lo-fi': 'violet',
  jazz: 'silver',
  soul: 'silver',
  hiphop: 'chrome',
  'hip-hop': 'chrome',
  'r&b': 'chrome',
  focus: 'mono',
  classical: 'mono',
  sad: 'monsoon',
  workout: 'ember',
  electronic: 'ember',
  dreamy: 'moths',
  night: 'moths',
  indie: 'star',
  alt: 'star',
};

export const sceneFor = (track) => {
  if (!track) return 'aurora';
  if (track.mood && MOODS[track.mood]) return MOODS[track.mood];
  const g = `${track.genre || ''} ${track.album || ''} ${track.title || ''}`.toLowerCase();
  for (const [k, v] of Object.entries(MOODS)) {
    if (g.includes(k)) return v;
  }
  const key = `${track.id || ''}-${track.title || ''}-${track.artist || ''}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SCENES[h % SCENES.length].id;
};

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `
precision highp float;
uniform vec2 res; uniform float t, bass, dpr; uniform int mode;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
}
float fbm(vec2 p){ return .55*noise(p) + .3*noise(p*2.03) + .15*noise(p*4.01); }

float mothShape(vec2 q, float flap, float ang){
  float c = cos(ang), s = sin(ang);
  q = mat2(c, -s, s, c) * q;
  q.x /= max(flap, .35);
  float r = length(q);
  float a = atan(q.y, abs(q.x));
  float wing = .22 * (1. + .55*sin(a*2. + .6)) * smoothstep(.1, .6, abs(q.x) + .05);
  float body = exp(-length(vec2(q.x*6., q.y*1.6))*8.);
  float glow = smoothstep(wing + .09, wing - .04, r) * smoothstep(.02, .12, abs(q.x) + abs(q.y)*.2);
  return clamp(glow + body * .9, 0., 1.);
}

vec3 scene(vec2 uv){
  vec2 p = vec2(uv.x * res.x / max(res.y, 1.), uv.y);
  if(mode==0){
    float edge = .42 + .28*uv.x + .12*(fbm(vec2(p.x*3., t*.1))-.5);
    float glow = smoothstep(edge-.06, edge+.04, uv.y) * (1.-smoothstep(edge+.1, .98, uv.y));
    glow *= .5 + fbm(p*3. + vec2(t*.08, 0.));
    vec3 c = mix(vec3(.01,.02,.05), vec3(.12,.05,.22), uv.y) + mix(vec3(.1,.9,.4), vec3(.2,.95,.9), uv.y)*glow*(1.+bass*.5);
    c += step(.994, hash(floor(p*90.))) * .5;
    float ridge = .12 + .16*fbm(vec2(p.x*4., 7.));
    if(uv.y < ridge) c = vec3(.005,.02,.02) + vec3(.1,.7,.5)*step(ridge-.006, uv.y);
    return c;
  }
  if(mode==1){
    float d = length((p - vec2(.5*res.x/max(res.y, 1.), .35)) * vec2(1.,1.2));
    float ring = exp(-pow((d - .38 - bass*.08 - .03*sin(t))*5., 2.));
    vec3 hue = .5 + .5*cos(6.28*(vec3(0.,.33,.67) + d*.9 - t*.05 + uv.x*.3));
    return hue*ring + .02;
  }
  if(mode==2){
    float n = fbm(p*1.6 + vec2(t*.05, -t*.04) + fbm(p*2. - t*.03));
    vec3 c = mix(vec3(.09,.08,.14), vec3(.28,.27,.78), smoothstep(.38,.6,n));
    c = mix(c, vec3(.86,.69,.91), smoothstep(.58,.78,n + bass*.08));
    return c + (hash(gl_FragCoord.xy + fract(t))-.5)*.14;
  }
  if(mode==3){
    float w = p.x*1.1 + p.y + .35*sin(p.y*4. + t*.25) + .2*fbm(p*2.);
    float band = pow(.5 + .5*sin(w*7. - t*.4), 6. - bass*3.);
    return mix(vec3(.01,.04,.08), vec3(1.,.92,.82), band);
  }
  if(mode==4){
    vec2 q = p*1.6;
    q += .7*vec2(fbm(q + t*.06), fbm(q + 5. - t*.05));
    q += .4*sin(q.yx*3. + t*.2 + bass);
    float v = .5 + .5*sin(q.x*4. + q.y*3.);
    vec3 c = vec3(smoothstep(.25,.95,v));
    c += vec3(.35,.08,-.05)*smoothstep(.5,.9,noise(q*1.5)) - vec3(.1,0.,-.08)*(1.-v);
    return c*v;
  }
  if(mode==5){
    float w = sin(p.x*7. + p.y*4. + 3.*fbm(p*2. + t*.07) - t*.3);
    return vec3(.06 + pow(max(w,0.), 3.) * fbm(p*3. - t*.05) * (1.3+bass));
  }
  if(mode==6){
    vec2 q = vec2(p.x*60. + p.y*8., p.y*5. + t*3.);
    float drop = step(.9, hash(floor(q))) * fract(q.y) * smoothstep(.5,.1, abs(fract(q.x)-.5));
    vec3 c = mix(vec3(.02,.04,.08), vec3(.12,.2,.34), fbm(p*2. + vec2(t*.04,0.)));
    return c + vec3(.5,.7,.9)*drop*(.6+bass);
  }
  if(mode==8){
    float ar = res.x / max(res.y, 1.);
    vec2 m1 = p - vec2(.45*ar + .04*sin(t*.4), .68 + .03*cos(t*.5));
    vec2 m2 = p - vec2(.55*ar - .04*cos(t*.35), .28 + .03*sin(t*.45));
    float flap1 = .78 + .22*sin(t*2.4 + bass*2.);
    float flap2 = .80 + .20*cos(t*2.1 + bass*2.);
    float g1 = mothShape(m1, flap1, -.35 + .08*sin(t*.6));
    float g2 = mothShape(m2, flap2, .25 + .08*cos(t*.5));
    float stipple = .62 + .38*hash(gl_FragCoord.xy + fract(t)*.1);
    float lum = clamp((g1 + g2)*(1. + bass*.35), 0., 1.) * stipple;
    vec3 bg = vec3(.012, .016, .028);
    vec3 mothCol = mix(vec3(.52, .66, .82), vec3(.95, .97, 1.), lum);
    return mix(bg, mothCol, lum);
  }
  if(mode==9){
    float ar = res.x / max(res.y, 1.);
    vec2 q = p - vec2(.5*ar, .5);
    float rot = .25*sin(t*.25);
    float cs = cos(rot), sn = sin(rot);
    q = mat2(cs, -sn, sn, cs) * q;
    float a = atan(q.y, q.x);
    float r = length(q) * (1. - bass*.12);
    float star = r / (.72 + .28*cos(a*5.));
    float ring1 = exp(-pow((star - .22 - .02*sin(t*1.2))*9., 2.));
    float ring2 = exp(-pow((star - .42 - .03*cos(t*.9))*6., 2.));
    float grain = (hash(gl_FragCoord.xy + fract(t)) - .5) * .10;
    vec3 base = vec3(.04, .02, .035);
    vec3 crimson = vec3(.78, .12, .26);
    vec3 highlight = vec3(.95, .42, .48);
    vec3 col = base + crimson * (ring1*.9 + ring2*1.1) + highlight * pow(ring1*ring2 + ring2, 2.) * .45;
    return clamp(col + grain, 0., 1.);
  }
  float d = length(p - vec2(.5*res.x/max(res.y, 1.), .15));
  float waves = pow(.5+.5*sin(d*18. - t*2.5 - bass*4.), 4.);
  float heat = exp(-d*1.8) * (.6 + waves + bass);
  return vec3(heat*1.3, heat*heat*.6, heat*.12) + .02;
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  if(mode==2 || mode==8 || mode==9){ gl_FragColor = vec4(scene(frag/res),1.); return; }
  float size = (mode==0 ? 6. : mode==4 ? 4. : 5.) * dpr;
  vec2 cell = (floor(frag/size)+.5)*size;
  vec3 c = scene(cell/res);
  vec2 f = abs(fract(frag/size)-.5);
  float mask;
  if(mode==0) mask = step(max(f.x,f.y), .4);
  else if(mode==4) mask = .65 + .35*step(length(f), .42);
  else {
    float r = .16 + .34*clamp(max(c.r,max(c.g,c.b)), 0., 1.);
    mask = 1.-smoothstep(r-.08, r+.08, length(f));
  }
  if(mode==4) c = scene(frag/res);
  gl_FragColor = vec4(c*mask, 1.);
}`;

const PHOTO_FRAG = `
precision highp float;
uniform vec2 res, imgRes;
uniform float t, bass;
uniform sampler2D tex;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }

void main(){
  vec2 uv = gl_FragCoord.xy / res;
  uv.y = 1.0 - uv.y;
  float screenAr = res.x / max(res.y, 1.0);
  float imgAr = imgRes.x / max(imgRes.y, 1.0);
  vec2 scale = screenAr > imgAr ? vec2(1.0, imgAr / screenAr) : vec2(screenAr / imgAr, 1.0);
  vec2 p = (uv - 0.5) * scale;
  float zoom = 1.02 + 0.02 * sin(t * 0.45) + bass * 0.04;
  p /= zoom;
  p.x += sin(p.y * 5.0 + t * 0.75) * (0.004 + bass * 0.01);
  p.y += cos(p.x * 4.5 + t * 0.65) * (0.004 + bass * 0.01);
  vec2 sampleUv = clamp(p + 0.5, 0.001, 0.999);
  vec3 col = texture2D(tex, sampleUv).rgb;
  col *= 0.98 + bass * 0.12;
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function PhotoShaderLayer({ imageUrl, bassRef }) {
  const ref = useRef(null);
  const readyRef = useRef(false);
  const imgSizeRef = useRef([1, 1]);
  const glRef = useRef(null);
  const texRef = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    glRef.current = gl;
    const program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, PHOTO_FRAG],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    texRef.current = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const u = Object.fromEntries(
      ['res', 'imgRes', 't', 'bass'].map((n) => [n, gl.getUniformLocation(program, n)])
    );
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const isLowPower =
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      Boolean(navigator.connection?.saveData);
    const maxDpr = isLowPower ? 1 : 1.5;

    let frame;
    const draw = (ms) => {
      if (readyRef.current) {
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
        gl.uniform2f(u.res, w, h);
        gl.uniform2f(u.imgRes, imgSizeRef.current[0], imgSizeRef.current[1]);
        gl.uniform1f(u.t, still ? 0 : ms / 1000);
        gl.uniform1f(u.bass, still ? 0 : (bassRef?.current?.bass || 0));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!still && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const onVis = () => {
      if (!document.hidden && !still) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    frame = requestAnimationFrame(draw);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(frame);
    };
  }, [bassRef]);

  // Swap texture in-place when imageUrl changes (keeps previous background visible until new one loads)
  useEffect(() => {
    if (!imageUrl || !glRef.current || !texRef.current) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !glRef.current || !texRef.current) return;
      const gl = glRef.current;
      imgSizeRef.current = [img.naturalWidth || 1, img.naturalHeight || 1];
      gl.bindTexture(gl.TEXTURE_2D, texRef.current);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      readyRef.current = true;
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return (
    <canvas
      ref={ref}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        background: 'radial-gradient(circle at 25% 20%, rgba(139,92,246,0.22), #06070f 70%)',
      }}
    />
  );
}

export function TideBackground({ scene = 'violet', imageUrl = '', bassRef, dim = 0.25 }) {
  const ref = useRef(null);
  const modeIdx = Math.max(0, SCENES.findIndex((s) => s.id === scene));
  const modeRef = useRef(modeIdx);
  modeRef.current = modeIdx;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const u = Object.fromEntries(
      ['res', 't', 'bass', 'dpr', 'mode'].map((n) => [n, gl.getUniformLocation(program, n)])
    );
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const isLowPower =
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      Boolean(navigator.connection?.saveData);
    const maxDpr = isLowPower ? 1 : 1.5;
    let frame;
    let startTimer;
    const draw = (ms) => {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      const bassVal = bassRef?.current?.bass || 0;
      gl.uniform2f(u.res, w, h);
      gl.uniform1f(u.t, still ? 4 : ms / 1000);
      gl.uniform1f(u.bass, still ? 0 : bassVal);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1i(u.mode, modeRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const onVis = () => {
      if (!document.hidden && !still) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    // Defer first heavy shader frame slightly so hero text and buttons paint immediately
    startTimer = setTimeout(() => {
      frame = requestAnimationFrame(draw);
    }, 30);
    return () => {
      clearTimeout(startTimer);
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(frame);
    };
  }, [bassRef]);

  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}>
      {imageUrl ? (
        <PhotoShaderLayer imageUrl={imageUrl} bassRef={bassRef} />
      ) : (
        <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block' }} />
      )}
      <div style={{ position: 'absolute', inset: 0, background: `rgba(6,7,15,${dim})` }} />
    </div>
  );
}
