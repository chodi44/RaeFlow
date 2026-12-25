import React, { useEffect, useRef } from 'react';

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  varying vec2 v_uv;

  uniform vec2 u_res;
  uniform float u_time;
  uniform float u_bass;
  uniform float u_mids;
  uniform float u_highs;
  uniform vec2 u_pointer;
  uniform float u_ripple;
  uniform int u_album;
  uniform int u_prev_album;
  uniform float u_blend;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  // 0: Blue Current — deep blue liquid glass with slow folding waves and soft highlights
  vec3 shaderBlueCurrent(vec2 uv, float t, float bass, float highs, float rip) {
    vec2 p = uv * (2.6 - bass * 0.45) + rip * 0.25;
    float q = fbm(p + vec2(t * 0.14, -t * 0.09));
    float r = fbm(p + 2.4 * q + vec2(-t * 0.11, t * 0.15));
    float fold = sin(r * 7.0 + p.x * 2.0 + t * 0.4) * 0.5 + 0.5;
    float spec = pow(clamp(1.0 - abs(fold - 0.5) * 3.2, 0.0, 1.0), 3.0);

    vec3 deep = vec3(0.02, 0.08, 0.20);
    vec3 mid  = vec3(0.07, 0.28, 0.55);
    vec3 glow = vec3(0.58, 0.84, 0.99);
    vec3 col = mix(deep, mid, r);
    col += glow * spec * (0.45 + bass * 0.4);
    float sparkle = pow(hash(floor(uv * 220.0 + t * 0.5)), 24.0) * highs * 1.8;
    return col + vec3(0.8, 0.95, 1.0) * sparkle;
  }

  // 1: Prism Flare — curved light strands bursting from a centre, rainbow edges on dark navy
  vec3 shaderPrismFlare(vec2 uv, float t, float bass, float highs, float rip) {
    vec2 c = (uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
    c -= rip * 0.12;
    float r = length(c) * (1.0 - bass * 0.18);
    float a = atan(c.y, c.x);

    float curve = a + sin(r * 5.0 - t * 0.7) * 0.65 + cos(r * 2.5 + t * 0.4) * 0.35;
    float sR = pow(abs(sin(curve * 3.0 + 0.15)), 9.0);
    float sG = pow(abs(sin(curve * 3.0 + 0.00)), 9.0);
    float sB = pow(abs(sin(curve * 3.0 - 0.15)), 9.0);

    float core = exp(-r * 3.2) * (0.65 + bass * 0.6);
    vec3 navy = vec3(0.025, 0.035, 0.09);
    vec3 rays = vec3(sR, sG, sB) * (0.55 + highs * 0.75) * smoothstep(1.3, 0.05, r);
    return navy + rays + vec3(0.85, 0.92, 1.0) * core;
  }

  // 2: Pearl Drift — flowing silver marble with pastel holographic shine and dark veins
  vec3 shaderPearlDrift(vec2 uv, float t, float bass, float highs, float rip) {
    vec2 p = uv * (3.0 - bass * 0.4) + rip * 0.2;
    float f = fbm(p + vec2(t * 0.1, t * 0.06));
    float vein = abs(sin((p.x + p.y) * 3.2 + f * 6.5));
    float darkVein = smoothstep(0.0, 0.22, vein);
    float holo = sin(f * 12.0 + t * 0.6);

    vec3 ink = vec3(0.06, 0.06, 0.09);
    vec3 silver = vec3(0.74, 0.77, 0.84);
    vec3 pastel = vec3(
      0.75 + 0.25 * sin(holo + 0.0),
      0.72 + 0.25 * sin(holo + 2.1),
      0.86 + 0.14 * sin(holo + 4.2)
    );
    vec3 col = mix(ink, mix(silver, pastel, 0.42 + highs * 0.35), darkVein);
    return col * (0.82 + bass * 0.25);
  }

  // 3: Violet Haze — large soft blobs of lilac, violet and ink with film grain
  vec3 shaderVioletHaze(vec2 uv, float t, float bass, float highs, float rip) {
    vec2 p = uv;
    vec2 b1 = vec2(0.28 + 0.14 * sin(t * 0.25), 0.72 + 0.1 * cos(t * 0.2));
    vec2 b2 = vec2(0.72 + 0.14 * cos(t * 0.18), 0.35 + 0.14 * sin(t * 0.22));
    float d1 = exp(-length(p - b1 - rip * 0.08) * (2.6 - bass * 0.6));
    float d2 = exp(-length(p - b2 + rip * 0.08) * (2.8 - bass * 0.5));

    vec3 ink = vec3(0.04, 0.035, 0.07);
    vec3 violet = vec3(0.32, 0.22, 0.68);
    vec3 lilac = vec3(0.863, 0.706, 0.910); // #DCB4E8

    vec3 col = ink;
    col = mix(col, violet, clamp(d2 * 1.15, 0.0, 1.0));
    col = mix(col, lilac, clamp(d1 * (0.85 + highs * 0.35), 0.0, 1.0));

    float grain = (hash(uv * u_res + fract(t) * 100.0) - 0.5) * (0.08 + highs * 0.06);
    return clamp(col + grain, 0.0, 1.0);
  }

  vec3 sampleAlbum(int idx, vec2 uv, float t, float bass, float highs, float rip) {
    if (idx == 0) return shaderBlueCurrent(uv, t, bass, highs, rip);
    if (idx == 1) return shaderPrismFlare(uv, t, bass, highs, rip);
    if (idx == 2) return shaderPearlDrift(uv, t, bass, highs, rip);
    return shaderVioletHaze(uv, t, bass, highs, rip);
  }

  void main() {
    float distPtr = length(v_uv - u_pointer);
    float rip = sin(distPtr * 26.0 - u_time * 5.0) * exp(-distPtr * 5.5) * u_ripple;

    float flowTime = u_time * (1.0 + u_mids * 1.4);
    vec3 curr = sampleAlbum(u_album, v_uv, flowTime, u_bass, u_highs, rip);
    vec3 prev = sampleAlbum(u_prev_album, v_uv, flowTime, u_bass, u_highs, rip);
    vec3 col = mix(prev, curr, clamp(u_blend, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function TidewaveShaders({ albumIndex = 0, audioBandsRef }) {
  const canvasRef = useRef(null);
  const targetAlbumRef = useRef(albumIndex);
  const prevAlbumRef = useRef(albumIndex);
  const blendRef = useRef(1);
  const pointerRef = useRef({ x: 0.5, y: 0.5, ripple: 0 });

  useEffect(() => {
    if (albumIndex !== targetAlbumRef.current) {
      prevAlbumRef.current = targetAlbumRef.current;
      targetAlbumRef.current = albumIndex;
      blendRef.current = 0;
    }
  }, [albumIndex]);

  useEffect(() => {
    const onMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      pointerRef.current.x = clientX / Math.max(window.innerWidth, 1);
      pointerRef.current.y = 1.0 - clientY / Math.max(window.innerHeight, 1);
      pointerRef.current.ripple = 1.0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onMove);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uBass = gl.getUniformLocation(prog, 'u_bass');
    const uMids = gl.getUniformLocation(prog, 'u_mids');
    const uHighs = gl.getUniformLocation(prog, 'u_highs');
    const uPointer = gl.getUniformLocation(prog, 'u_pointer');
    const uRipple = gl.getUniformLocation(prog, 'u_ripple');
    const uAlbum = gl.getUniformLocation(prog, 'u_album');
    const uPrev = gl.getUniformLocation(prog, 'u_prev_album');
    const uBlend = gl.getUniformLocation(prog, 'u_blend');

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let rafId;
    let start = performance.now();

    const draw = (now) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.floor(window.innerWidth * dpr * 0.75);
      const h = Math.floor(window.innerHeight * dpr * 0.75);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }

      const elapsed = reducedMotion ? 1.5 : (now - start) / 1000;
      const bands = audioBandsRef?.current || { bass: 0, mids: 0, highs: 0 };
      blendRef.current = Math.min(1, blendRef.current + 0.03);
      pointerRef.current.ripple *= 0.94;

      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uBass, bands.bass || 0);
      gl.uniform1f(uMids, bands.mids || 0);
      gl.uniform1f(uHighs, bands.highs || 0);
      gl.uniform2f(uPointer, pointerRef.current.x, pointerRef.current.y);
      gl.uniform1f(uRipple, reducedMotion ? 0 : pointerRef.current.ripple);
      gl.uniform1i(uAlbum, targetAlbumRef.current);
      gl.uniform1i(uPrev, prevAlbumRef.current);
      gl.uniform1f(uBlend, blendRef.current);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [audioBandsRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}
