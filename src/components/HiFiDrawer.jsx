import React from 'react';
import { X, Sparkles, RotateCcw, Activity } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS, hifiEngine } from '../audio/hifiEngine';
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
  currentTrack,
  streamQuality,
  onChangeQuality,
  crossfadeSec,
  onChangeCrossfade,
}) {
  if (!open) return null;
  const signal = hifiEngine.evaluateSignalPath(currentTrack);
  const caps = hifiEngine.getOutputCapabilities();

  return (
    <aside className="drawer-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#fbbf24" />
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Hi-Res Studio & Equalizer</h3>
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
            Hi-Res DSP Engine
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

      {/* Honest Signal Path & Device Readout */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 12,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.1)',
          marginBottom: 14,
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#6ee7b7' }}>
            <Activity size={14} /> Signal Path: {signal.status}
          </span>
          {signal.isBitExact && <span className="hifi-pill">BIT-EXACT</span>}
        </div>
        <div style={{ color: '#d1d5db' }}>{signal.sourceText}</div>
        <div style={{ color: '#9ca3af', marginTop: 2 }}>{signal.outputText}</div>
        <div style={{ color: '#9ca3af', marginTop: 2, fontSize: 11 }}>
          Network: {caps.effectiveType.toUpperCase()} {caps.baseLatencyMs !== null ? `• Latency: ${caps.baseLatencyMs}ms` : ''}
        </div>
      </div>

      {/* Streaming Quality & Crossfade */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 10.5, color: '#9ca3af', fontWeight: 700, marginBottom: 4 }}>STREAM QUALITY</div>
          <select
            value={streamQuality}
            onChange={(e) => onChangeQuality(e.target.value)}
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: 9,
              padding: '6px 8px',
              fontSize: 12,
            }}
          >
            <option value="auto" style={{ background: '#12101e' }}>Auto (Network)</option>
            <option value="data_saver" style={{ background: '#12101e' }}>Data Saver (96k AAC)</option>
            <option value="high" style={{ background: '#12101e' }}>High (320k AAC)</option>
            <option value="lossless" style={{ background: '#12101e' }}>Lossless (16-bit / 44.1 kHz)</option>
            <option value="hires" style={{ background: '#12101e' }}>Hi-Res Lossless (24-bit / 192 kHz)</option>
          </select>
        </div>
        <div>
          <div style={{ fontSize: 10.5, color: '#9ca3af', fontWeight: 700, marginBottom: 4 }}>CROSSFADE / GAPLESS</div>
          <select
            value={crossfadeSec}
            onChange={(e) => onChangeCrossfade(Number(e.target.value))}
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: 9,
              padding: '6px 8px',
              fontSize: 12,
            }}
          >
            <option value={0} style={{ background: '#12101e' }}>Gapless (0s)</option>
            <option value={3} style={{ background: '#12101e' }}>Smooth (3s)</option>
            <option value={6} style={{ background: '#12101e' }}>DJ Blend (6s)</option>
          </select>
        </div>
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
