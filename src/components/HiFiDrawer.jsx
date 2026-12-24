import React from 'react';
import { X, Sparkles, RotateCcw } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS } from '../audio/hifiEngine';
import VisualizerCanvas from './VisualizerCanvas';

export default function HiFiDrawer({
  open,
  onClose,
  hifiEnabled,
  onToggleHiFi,
  eqGains,
  activePreset,
  onSelectPreset,
  onChangeBand,
  isPlaying,
}) {
  if (!open) return null;

  return (
    <aside className="drawer-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#fbbf24" />
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Hi-Fi Studio & Equalizer</h3>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close">
          <X size={18} />
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px',
          borderRadius: 12,
          background: hifiEnabled ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${hifiEnabled ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255,255,255,0.08)'}`,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: hifiEnabled ? '#fbbf24' : '#e5e7eb' }}>
            Hi-Fi Lossless DSP Engine
          </div>
          <div style={{ fontSize: 11.5, color: '#9ca3af', marginTop: 2 }}>
            10-Band Parametric EQ + Dynamic Mastering
          </div>
        </div>
        <button
          className={hifiEnabled ? 'btn-primary' : 'btn-secondary'}
          style={{ padding: '6px 14px', fontSize: 12 }}
          onClick={onToggleHiFi}
        >
          {hifiEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: 8 }}>
          Live Spectrum Analyzer
        </div>
        <VisualizerCanvas isPlaying={isPlaying} height={95} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
            Sound Presets
          </span>
          <button
            className="icon-btn"
            onClick={() => onSelectPreset('Flat')}
            title="Reset to Flat"
            style={{ fontSize: 11, gap: 4 }}
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {Object.keys(EQ_PRESETS).map((name) => (
            <button
              key={name}
              className={`genre-pill ${activePreset === name ? 'active' : ''}`}
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => onSelectPreset(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: 8 }}>
          10-Band Equalizer (±12 dB)
        </div>
        <div className="eq-grid">
          {EQ_BANDS.map((band, idx) => (
            <div key={band.freq} className="eq-band">
              <span style={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', color: '#34d399' }}>
                {eqGains[idx] > 0 ? `+${eqGains[idx].toFixed(1)}` : eqGains[idx].toFixed(1)}
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={eqGains[idx]}
                onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
              />
              <span style={{ fontSize: 10, color: '#9ca3af', fontWeight: 600 }}>{band.label}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
