import React, { useEffect, useMemo, useState } from 'react';
import { X, Sparkles, RotateCcw, Activity, Headphones, Speaker, ShieldCheck } from 'lucide-react';
import {
  EQ_BANDS,
  EQ_PRESETS,
  SPATIAL_MODES,
  computeFrequencyResponseDb,
  estimateCombinedBoostDb,
  hifiEngine,
} from '../audio/hifiEngine';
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
  const [studioTab, setStudioTab] = useState('eq'); // 'eq' | 'spatial' | 'signal'
  const [procMode, setProcMode] = useState(hifiEnabled ? 'studio_eq' : 'direct');
  const [preampDb, setPreampDb] = useState(hifiEngine.preampDb || 0);
  const [limiterOn, setLimiterOn] = useState(hifiEngine.limiterEnabled);
  const [compareBypass, setCompareBypass] = useState(false);
  const [spatialMode, setSpatialMode] = useState(hifiEngine.spatialMode || 'original');
  const [spatialParams, setSpatialParams] = useState({ ...hifiEngine.spatialParams });
  const [customPresets, setCustomPresets] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('raeflow_eq_presets') || '{}');
    } catch {
      return {};
    }
  });
  const [presetNameInput, setPresetNameInput] = useState('');
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('default');

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audiooutput')))
      .catch(() => {});
  }, [open]);

  const combinedBoost = useMemo(() => estimateCombinedBoostDb(eqGains), [eqGains]);
  const recommendedPreamp = combinedBoost > 0.5 ? -Math.min(12, Math.ceil(combinedBoost)) : 0;

  const responsePath = useMemo(() => {
    const pts = computeFrequencyResponseDb(
      compareBypass || procMode === 'direct' ? EQ_PRESETS.Flat : eqGains,
      compareBypass || procMode === 'direct' ? 0 : preampDb
    );
    const w = 320;
    const h = 76;
    return pts
      .map((pt, idx) => {
        const x = (idx / Math.max(1, pts.length - 1)) * w;
        const clamped = Math.max(-15, Math.min(15, pt.db));
        const y = h / 2 - (clamped / 15) * (h / 2 - 6);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [eqGains, preampDb, compareBypass, procMode]);

  if (!open) return null;

  const signal = hifiEngine.evaluateSignalPath(currentTrack);
  const caps = hifiEngine.getOutputCapabilities();
  const allPresets = { ...EQ_PRESETS, ...customPresets };

  const handleModeSwitch = (mode) => {
    setProcMode(mode);
    setCompareBypass(false);
    hifiEngine.setProcessingMode(mode);
    if ((mode === 'studio_eq') !== hifiEnabled) {
      onToggleHiFi();
    }
  };

  const handleSpatialSelect = (id) => {
    const base = SPATIAL_MODES[id] || SPATIAL_MODES.original;
    setSpatialMode(id);
    setSpatialParams({ ...base });
    hifiEngine.setSpatialMode(id);
  };

  const handleSpatialParam = (key, val) => {
    const next = { ...spatialParams, [key]: val };
    setSpatialMode('custom');
    setSpatialParams(next);
    hifiEngine.setSpatialMode('custom', next);
  };

  const saveCustomPreset = (e) => {
    e.preventDefault();
    const name = presetNameInput.trim();
    if (!name) return;
    const next = { ...customPresets, [name]: [...eqGains] };
    setCustomPresets(next);
    try {
      localStorage.setItem('raeflow_eq_presets', JSON.stringify(next));
    } catch {}
    setPresetNameInput('');
    onSelectPreset(name);
  };

  const rad = ((spatialParams.angle || 30) * Math.PI) / 180;
  const normDist = Math.min(1, Math.max(0.25, (spatialParams.distance || 1.8) / 4));
  const lx = 50 - Math.sin(rad) * normDist * 38;
  const rx = 50 + Math.sin(rad) * normDist * 38;
  const sy = 56 - Math.cos(rad) * normDist * 40;

  return (
    <aside className="drawer-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#dcb4e8" />
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Sound Lab & 3D Spatial</h3>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close">
          <X size={18} />
        </button>
      </div>

      {/* Mode Switcher: Studio EQ | Hi-Res | Direct */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
        {[
          { id: 'studio_eq', label: 'Studio EQ' },
          { id: 'hires', label: 'Hi-Res' },
          { id: 'direct', label: 'Direct' },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            className={`filter-pill ${procMode === m.id ? 'active' : ''}`}
            style={{ padding: '7px 8px', fontSize: 12 }}
            onClick={() => handleModeSwitch(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Drawer Sub-Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 14 }}>
        {[
          { id: 'eq', label: '10-Band EQ' },
          { id: 'spatial', label: '3D Spatial' },
          { id: 'signal', label: 'Signal & DAC' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`genre-pill ${studioTab === t.id ? 'active' : ''}`}
            style={{ padding: '6px 8px', fontSize: 12 }}
            onClick={() => setStudioTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {studioTab === 'eq' && (
        <>
          {/* Frequency Response Curve Graph */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 14,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(220,180,232,0.18)',
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#a9a6b8', marginBottom: 6 }}>
              <span>Frequency Response ({compareBypass ? 'A/B Bypass' : procMode === 'direct' ? 'Direct' : activePreset})</span>
              <span style={{ color: combinedBoost > 3 ? '#fcd34d' : '#6ee7b7' }}>
                Peak +{combinedBoost.toFixed(1)} dB
              </span>
            </div>
            <svg viewBox="0 0 320 76" style={{ width: '100%', height: 76, display: 'block' }}>
              <line x1="0" y1="38" x2="320" y2="38" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />
              <path d={responsePath} fill="none" stroke="#dcb4e8" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>

          {/* Preamp, Headroom & A/B Compare */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
              <span style={{ minWidth: 56, color: '#a9a6b8' }}>Preamp</span>
              <input
                type="range"
                className="range-slider"
                min={-12}
                max={6}
                step={0.5}
                value={preampDb}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setPreampDb(v);
                  hifiEngine.setPreamp(v);
                }}
              />
              <span style={{ minWidth: 46, textAlign: 'right', fontFamily: 'JetBrains Mono, monospace', color: '#e8c78a' }}>
                {preampDb > 0 ? `+${preampDb}` : preampDb} dB
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {recommendedPreamp < 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                  onClick={() => {
                    setPreampDb(recommendedPreamp);
                    hifiEngine.setPreamp(recommendedPreamp);
                  }}
                >
                  Auto Headroom ({recommendedPreamp} dB)
                </button>
              )}
              <button
                type="button"
                className={`btn-secondary`}
                style={{ padding: '5px 10px', fontSize: 11, borderColor: limiterOn ? '#dcb4e8' : undefined }}
                onClick={() => {
                  const next = !limiterOn;
                  setLimiterOn(next);
                  hifiEngine.setLimiter(next);
                }}
              >
                Limiter: {limiterOn ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: 11, borderColor: compareBypass ? '#fcd34d' : undefined }}
                onClick={() => {
                  const next = !compareBypass;
                  setCompareBypass(next);
                  hifiEngine.setProcessingMode(next ? 'direct' : procMode);
                }}
              >
                {compareBypass ? 'Compare: Bypassed' : 'Compare A/B'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: 11 }}
                onClick={() => {
                  setPreampDb(0);
                  hifiEngine.setPreamp(0);
                  onSelectPreset('Flat');
                }}
              >
                <RotateCcw size={12} /> Flat
              </button>
            </div>
          </div>

          {/* Presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {Object.keys(allPresets).map((name) => (
              <button
                key={name}
                type="button"
                className={`genre-pill ${activePreset === name ? 'active' : ''}`}
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={() => {
                  if (customPresets[name]) {
                    hifiEngine.applyPreset(customPresets[name]);
                  }
                  onSelectPreset(name);
                }}
              >
                {name}
              </button>
            ))}
          </div>

          {/* 10-Band EQ (double-tap to reset to 0 dB) */}
          <div className="eq-grid" style={{ marginBottom: 12 }}>
            {EQ_BANDS.map((band, idx) => (
              <div key={band.freq} className="eq-band">
                <span style={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', color: '#dcb4e8' }}>
                  {eqGains[idx] > 0 ? `+${eqGains[idx].toFixed(1)}` : eqGains[idx].toFixed(1)}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={eqGains[idx]}
                  onDoubleClick={() => onChangeBand(idx, 0)}
                  onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
                  title="Double-tap to reset to 0 dB"
                />
                <span style={{ fontSize: 10, color: '#9ca3af', fontWeight: 600 }}>{band.label}</span>
              </div>
            ))}
          </div>

          {/* Save Custom Preset */}
          <form onSubmit={saveCustomPreset} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              placeholder="Save preset name..."
              style={{
                flex: 1,
                minHeight: 38,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: 10,
                padding: '0 10px',
                color: '#fff',
                fontSize: 12.5,
              }}
            />
            <button type="submit" className="btn-primary" style={{ minHeight: 38, padding: '0 14px', fontSize: 12 }}>
              Save
            </button>
          </form>

          <VisualizerCanvas isPlaying={isPlaying} height={78} />
        </>
      )}

      {studioTab === 'spatial' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Object.values(SPATIAL_MODES).map((sm) => (
              <button
                key={sm.id}
                type="button"
                className={`genre-pill ${spatialMode === sm.id ? 'active' : ''}`}
                style={{ padding: '6px 11px', fontSize: 12 }}
                onClick={() => handleSpatialSelect(sm.id)}
              >
                {sm.label}
              </button>
            ))}
          </div>

          {/* Interactive 3D Sound Room Radar */}
          <div
            style={{
              position: 'relative',
              height: 170,
              borderRadius: 18,
              background: 'radial-gradient(circle at 50% 56%, rgba(220,180,232,0.14), rgba(6,7,15,0.9))',
              border: '1px solid rgba(220,180,232,0.22)',
              overflow: 'hidden',
            }}
          >
            <div style={{ position: 'absolute', top: 8, left: 12, fontSize: 10.5, color: '#a9a6b8', fontWeight: 700 }}>
              FRONT • HRTF 3D ROOM
            </div>
            {/* Listener (YOU) */}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '62%',
                transform: 'translate(-50%, -50%)',
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.14)',
                border: '2px solid #dcb4e8',
                display: 'grid',
                placeItems: 'center',
                fontSize: 10,
                fontWeight: 800,
              }}
            >
              YOU
            </div>
            {/* Left & Right Virtual Speakers */}
            {[
              { label: 'L', x: lx, y: sy },
              { label: 'R', x: rx, y: sy },
            ].map((spk) => (
              <div
                key={spk.label}
                style={{
                  position: 'absolute',
                  left: `${spk.x}%`,
                  top: `${spk.y}%`,
                  transform: 'translate(-50%, -50%)',
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: spatialMode === 'original' ? 'rgba(255,255,255,0.14)' : '#dcb4e8',
                  color: spatialMode === 'original' ? '#fff' : '#06070f',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 11,
                  fontWeight: 800,
                  transition: 'all 0.2s ease',
                }}
              >
                {spk.label}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ minWidth: 68, color: '#a9a6b8' }}>Angle</span>
              <input
                type="range"
                className="range-slider"
                min={10}
                max={90}
                value={spatialParams.angle}
                onChange={(e) => handleSpatialParam('angle', Number(e.target.value))}
              />
              <span style={{ minWidth: 36, textAlign: 'right' }}>{spatialParams.angle}°</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ minWidth: 68, color: '#a9a6b8' }}>Distance</span>
              <input
                type="range"
                className="range-slider"
                min={0.8}
                max={4.0}
                step={0.1}
                value={spatialParams.distance}
                onChange={(e) => handleSpatialParam('distance', Number(e.target.value))}
              />
              <span style={{ minWidth: 36, textAlign: 'right' }}>{spatialParams.distance.toFixed(1)}m</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ minWidth: 68, color: '#a9a6b8' }}>Height</span>
              <input
                type="range"
                className="range-slider"
                min={-1.0}
                max={1.5}
                step={0.1}
                value={spatialParams.height}
                onChange={(e) => handleSpatialParam('height', Number(e.target.value))}
              />
              <span style={{ minWidth: 36, textAlign: 'right' }}>{spatialParams.height.toFixed(1)}m</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ minWidth: 68, color: '#a9a6b8' }}>Reverb</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={0.6}
                step={0.02}
                value={spatialParams.reverb}
                onChange={(e) => handleSpatialParam('reverb', Number(e.target.value))}
              />
              <span style={{ minWidth: 36, textAlign: 'right' }}>{Math.round(spatialParams.reverb * 100)}%</span>
            </label>
          </div>

          <div style={{ fontSize: 11.5, color: '#a9a6b8', lineHeight: 1.45 }}>
            <Headphones size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Stereo tracks use Web Audio HRTF virtual speaker placement. Direct mode bypasses all spatial effects.
          </div>
        </div>
      )}

      {studioTab === 'signal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              fontSize: 12.5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#6ee7b7' }}>
                <Activity size={14} /> {signal.status}
              </span>
              {signal.isBitExact && (
                <span className="hifi-pill">
                  <ShieldCheck size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                  DIRECT PATH
                </span>
              )}
            </div>
            <div style={{ color: '#f5f3f8', marginBottom: 4 }}>
              <b>Source:</b> {signal.sourceText}
            </div>
            <div style={{ color: '#a9a6b8', marginBottom: 4 }}>
              <b>Processing:</b> {signal.outputText}
            </div>
            <div style={{ color: '#a9a6b8', fontSize: 11.5 }}>
              <b>AudioContext:</b> {caps.sampleRateKhz} kHz • <b>Output Hardware:</b> Managed by device
              {caps.baseLatencyMs !== null ? ` • Latency: ${caps.baseLatencyMs}ms` : ''}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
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

          <div>
            <div style={{ fontSize: 10.5, color: '#9ca3af', fontWeight: 700, marginBottom: 4 }}>
              <Speaker size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              AUDIO OUTPUT DEVICE
            </div>
            <select
              value={selectedDevice}
              onChange={(e) => setSelectedDevice(e.target.value)}
              style={{
                width: '100%',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: 9,
                padding: '7px 10px',
                fontSize: 12,
              }}
            >
              {devices.length === 0 ? (
                <option value="default" style={{ background: '#12101e' }}>System Default Output</option>
              ) : (
                devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId} style={{ background: '#12101e' }}>
                    {d.label || `Audio Output ${i + 1}`}
                  </option>
                ))
              )}
            </select>
            <div style={{ fontSize: 11, color: '#a9a6b8', marginTop: 6 }}>
              Bluetooth playback may use lossy codec compression (AAC/SBC). Browsers do not expose verified bit-perfect DAC paths.
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
