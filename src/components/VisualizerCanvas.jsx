import React, { useEffect, useRef } from 'react';
import { hifiEngine } from '../audio/hifiEngine';

export default function VisualizerCanvas({ isPlaying, height = 90 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const data = hifiEngine.getFrequencyData();
      const barCount = 48;
      const gap = 3;
      const barWidth = (w - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        let val = 0;
        if (data && isPlaying) {
          const idx = Math.floor((i / barCount) * (data.length * 0.65));
          val = data[idx] / 255;
        } else {
          val = 0.06;
        }

        const barH = Math.max(4, val * (h - 6));
        const x = i * (barWidth + gap);
        const y = h - barH;

        const grad = ctx.createLinearGradient(0, h, 0, y);
        grad.addColorStop(0, '#10b981');
        grad.addColorStop(0.6, '#06b6d4');
        grad.addColorStop(1, '#fbbf24');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 3);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      width={340}
      height={height}
      style={{
        width: '100%',
        height: `${height}px`,
        borderRadius: '10px',
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.06)',
        padding: '6px',
      }}
    />
  );
}
