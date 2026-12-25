import React, { useEffect, useRef } from 'react';

/**
 * Pixel-Art Space, Cobalt-Blue Planetary Arc & Emerald Horizon Canvas.
 * Matches deep space black (#04060c), glowing electric blue arc, and emerald pixel grass horizon.
 */
export default function MatrixBackdrop({ isPlaying }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId;
    let t = 0;

    // Pre-generate deterministic twinkling pixel stars
    const stars = Array.from({ length: 55 }, (_, i) => ({
      x: ((i * 97) % 160) * 4,
      y: ((i * 53) % 62) * 4,
      phase: i * 0.7,
      size: i % 5 === 0 ? 4 : 3,
    }));

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#04060c';
      ctx.fillRect(0, 0, w, h);

      t += isPlaying ? 0.03 : 0.012;
      const block = 8;

      // 1. Twinkling pixel stars in upper left / space
      for (const s of stars) {
        const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.phase));
        ctx.fillStyle = `rgba(219, 234, 254, ${alpha.toFixed(2)})`;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }

      // 2. Pixelated Cobalt-Blue Planetary Arc (right side)
      const cx = w * 1.08;
      const cy = h * 0.88;
      const radius = w * 0.72;
      const horizonY = Math.floor(h * 0.74);

      for (let py = 0; py < horizonY; py += block) {
        for (let px = Math.floor(w * 0.34); px < w; px += block) {
          const dx = px - cx;
          const dy = py - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > radius + 16) continue;

          // Edge glow + interior pixel noise
          const edgeDist = Math.abs(dist - radius);
          const shimmer = 0.5 + 0.5 * Math.sin(px * 0.05 + py * 0.05 + t);
          if (dist <= radius) {
            const depth = Math.min(1, (radius - dist) / 140);
            const isRim = edgeDist < 18;
            const r = isRim ? 56 : Math.round(28 + shimmer * 65 * (1 - depth * 0.4));
            const g = isRim ? 189 : Math.round(95 + shimmer * 95 * (1 - depth * 0.3));
            const b = isRim ? 248 : Math.round(190 + shimmer * 65);
            const a = isRim ? 0.92 : 0.32 + shimmer * 0.42;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
            ctx.fillRect(px, py, block - 1, block - 1);
          } else if (edgeDist < 22) {
            ctx.fillStyle = `rgba(56, 189, 248, ${(0.35 * (1 - edgeDist / 22)).toFixed(2)})`;
            ctx.fillRect(px, py, block - 1, block - 1);
          }
        }
      }

      // 3. Pixelated Emerald-Green Horizon (bottom)
      for (let py = horizonY; py < h; py += block) {
        const rowDepth = (py - horizonY) / (h - horizonY);
        for (let px = 0; px < w; px += block) {
          const wave = 0.5 + 0.5 * Math.sin(px * 0.04 + py * 0.08 + t * 0.8);
          const highlight = rowDepth < 0.28 ? (1 - rowDepth / 0.28) * 0.55 : 0;
          const r = Math.round(16 + highlight * 75 + wave * 20);
          const g = Math.round(68 + highlight * 145 + wave * 45 * (1 - rowDepth));
          const b = Math.round(22 + highlight * 35);
          const a = Math.max(0.18, 0.88 - rowDepth * 0.55);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
          ctx.fillRect(px, py, block - 1, block - 1);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={360}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        pointerEvents: 'none',
        zIndex: 0,
        opacity: 0.72,
      }}
    />
  );
}
