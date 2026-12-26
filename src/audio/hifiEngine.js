export const EQ_BANDS = [
  { freq: 31, label: '31' },
  { freq: 62, label: '62' },
  { freq: 125, label: '125' },
  { freq: 250, label: '250' },
  { freq: 500, label: '500' },
  { freq: 1000, label: '1k' },
  { freq: 2000, label: '2k' },
  { freq: 4000, label: '4k' },
  { freq: 8000, label: '8k' },
  { freq: 16000, label: '16k' },
];

export const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Hi-Fi Studio': [3.0, 2.0, 1.0, 0, -0.5, 0, 1.5, 2.5, 3.0, 2.0],
  'Bass Boost': [6.0, 5.0, 3.5, 1.5, 0, 0, 0, 0.5, 1.0, 1.0],
  Vocal: [-2.0, -1.5, 0, 1.5, 3.5, 4.5, 4.0, 2.5, 1.0, 0],
  Acoustic: [2.0, 1.5, 1.0, 0.5, 0, 1.0, 2.0, 2.5, 2.0, 1.5],
  Electronic: [5.0, 4.0, 2.0, 0, -1.5, 0, 1.5, 3.5, 4.5, 4.0],
  Classical: [1.5, 1.0, 0, 0, 0, 0, 0.5, 1.5, 2.0, 2.5],
  Rock: [4.0, 3.0, 1.5, -0.5, -1.0, 0.5, 2.0, 3.5, 3.5, 2.5],
  Jazz: [2.0, 1.5, 1.0, 1.5, 0, -0.5, 1.0, 2.0, 2.5, 1.5],
  'Night Listening': [2.5, 1.5, 0, -1.0, 0, 1.0, 1.5, 1.0, 0.5, 0],
};

export const SPATIAL_MODES = {
  original: { id: 'original', label: 'Original Stereo', angle: 30, distance: 1.5, height: 0, reverb: 0 },
  studio: { id: 'studio', label: 'Virtual Studio', angle: 32, distance: 1.8, height: 0.1, reverb: 0.12 },
  cinema: { id: 'cinema', label: 'Cinema', angle: 52, distance: 2.6, height: 0.3, reverb: 0.24 },
  hall: { id: 'hall', label: 'Concert Hall', angle: 60, distance: 3.4, height: 0.5, reverb: 0.42 },
  custom: { id: 'custom', label: 'Custom 3D Room', angle: 40, distance: 2.0, height: 0.2, reverb: 0.2 },
};

// Pure peaking biquad magnitude (dB) at frequency f for automated response graph & headroom math
export function peakingMagnitudeDb(f, fc, gainDb, Q = 1.4, sampleRate = 48000) {
  if (!gainDb || f >= sampleRate / 2) return 0;
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const alpha = Math.sin(w0) / (2 * Q);
  const b0 = 1 + alpha * A;
  const b1 = -2 * Math.cos(w0);
  const b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha / A;

  const w = (2 * Math.PI * f) / sampleRate;
  const cosW = Math.cos(w);
  const cos2W = Math.cos(2 * w);
  const sinW = Math.sin(w);
  const sin2W = Math.sin(2 * w);

  const numRe = b0 + b1 * cosW + b2 * cos2W;
  const numIm = -b1 * sinW - b2 * sin2W;
  const denRe = a0 + a1 * cosW + a2 * cos2W;
  const denIm = -a1 * sinW - a2 * sin2W;
  const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-12, denRe * denRe + denIm * denIm);
  return 10 * Math.log10(Math.max(1e-12, magSq));
}

export function computeFrequencyResponseDb(gains, preampDb = 0, sampleRate = 48000, freqs = null) {
  const testFreqs =
    freqs || [25, 31, 45, 62, 90, 125, 180, 250, 360, 500, 720, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12000, 16000];
  return testFreqs.map((f) => {
    let totalDb = preampDb;
    for (let i = 0; i < EQ_BANDS.length; i++) {
      totalDb += peakingMagnitudeDb(f, EQ_BANDS[i].freq, gains[i] || 0, 1.4, sampleRate);
    }
    return { freq: f, db: Number(totalDb.toFixed(2)) };
  });
}

export function estimateCombinedBoostDb(gains, sampleRate = 48000) {
  const curve = computeFrequencyResponseDb(gains, 0, sampleRate);
  let maxDb = 0;
  for (const pt of curve) {
    if (pt.db > maxDb) maxDb = pt.db;
  }
  return Number(maxDb.toFixed(2));
}

function dbToLinear(db) {
  return Math.pow(10, db / 20);
}

class HiFiAudioEngine {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.preampNode = null;
    this.filters = [];
    this.limiter = null;
    this.analyser = null;
    this.masterGain = null;

    // Spatial 3D Nodes (HRTF Left & Right Virtual Speakers + Room Convolver)
    this.splitter = null;
    this.pannerL = null;
    this.pannerR = null;
    this.dryGain = null;
    this.wetGain = null;
    this.reverbGain = null;
    this.convolver = null;

    this.processingMode = 'studio_eq'; // 'hires' | 'studio_eq' | 'direct'
    this.hifiEnabled = true;
    this.limiterEnabled = true;
    this.preampDb = 0;
    this.gains = [...EQ_PRESETS['Hi-Fi Studio']];

    this.spatialMode = 'original';
    this.spatialParams = { ...SPATIAL_MODES.original };
    this.freqData = null;
  }

  _buildRoomImpulse(ctx, seconds = 1.6, decay = 2.4) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  init(audioEl) {
    if (!audioEl || this.ctx) return;
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.source = this.ctx.createMediaElementSource(audioEl);
    } catch {
      this.ctx = null;
      return;
    }

    this.preampNode = this.ctx.createGain();
    this.preampNode.gain.value = this.hifiEnabled ? dbToLinear(this.preampDb) : 1;

    this.filters = EQ_BANDS.map((band, idx) => {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = band.freq;
      filter.Q.value = 1.4;
      filter.gain.value = this.hifiEnabled ? this.gains[idx] : 0;
      return filter;
    });

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.5;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = this.limiterEnabled && this.hifiEnabled ? 12 : 1;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.12;

    // Spatial 3D HRTF Graph
    this.splitter = this.ctx.createChannelSplitter(2);
    this.pannerL = this.ctx.createPanner();
    this.pannerR = this.ctx.createPanner();
    this.pannerL.panningModel = 'HRTF';
    this.pannerR.panningModel = 'HRTF';
    this.pannerL.distanceModel = 'inverse';
    this.pannerR.distanceModel = 'inverse';

    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();
    this.reverbGain = this.ctx.createGain();
    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = this._buildRoomImpulse(this.ctx);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    // Chain: source -> preamp -> 10 EQ filters -> limiter -> [dry | HRTF spatial + reverb] -> analyser -> masterGain -> destination
    let node = this.source;
    node.connect(this.preampNode);
    node = this.preampNode;
    for (const filter of this.filters) {
      node.connect(filter);
      node = filter;
    }
    node.connect(this.limiter);

    // Dry path
    this.limiter.connect(this.dryGain);
    this.dryGain.connect(this.analyser);

    // Wet HRTF 3D Spatial path
    this.limiter.connect(this.splitter);
    this.splitter.connect(this.pannerL, 0);
    this.splitter.connect(this.pannerR, 1);
    this.pannerL.connect(this.wetGain);
    this.pannerR.connect(this.wetGain);
    this.wetGain.connect(this.analyser);

    // Room reflections / reverb path
    this.wetGain.connect(this.convolver);
    this.convolver.connect(this.reverbGain);
    this.reverbGain.connect(this.analyser);

    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this._applySpatialGraph();
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  _smoothParam(param, value) {
    if (!param) return;
    if (this.ctx) {
      param.setTargetAtTime(value, this.ctx.currentTime, 0.015);
    } else {
      param.value = value;
    }
  }

  setProcessingMode(mode) {
    this.processingMode = mode;
    const eqActive = mode === 'studio_eq';
    this.hifiEnabled = eqActive;
    this._smoothParam(this.preampNode?.gain, eqActive ? dbToLinear(this.preampDb) : 1);
    this.filters.forEach((f, idx) => {
      this._smoothParam(f.gain, eqActive ? this.gains[idx] : 0);
    });
    if (this.limiter) {
      this.limiter.ratio.value = eqActive && this.limiterEnabled ? 12 : 1;
    }
    this._applySpatialGraph();
  }

  setHiFiMode(enabled) {
    this.setProcessingMode(enabled ? 'studio_eq' : 'direct');
  }

  setPreamp(db) {
    this.preampDb = Math.max(-12, Math.min(6, db));
    if (this.hifiEnabled) {
      this._smoothParam(this.preampNode?.gain, dbToLinear(this.preampDb));
    }
  }

  setLimiter(enabled) {
    this.limiterEnabled = enabled;
    if (this.limiter) {
      this.limiter.ratio.value = enabled && this.hifiEnabled ? 12 : 1;
    }
  }

  setBandGain(index, db) {
    this.gains[index] = Math.max(-12, Math.min(12, db));
    if (this.filters[index] && this.hifiEnabled) {
      this._smoothParam(this.filters[index].gain, this.gains[index]);
    }
  }

  applyPreset(gainsArray) {
    this.gains = [...gainsArray];
    this.filters.forEach((f, idx) => {
      this._smoothParam(f.gain, this.hifiEnabled ? this.gains[idx] : 0);
    });
  }

  setSpatialMode(modeId, customOverrides = null) {
    const base = SPATIAL_MODES[modeId] || SPATIAL_MODES.original;
    this.spatialMode = base.id;
    this.spatialParams = { ...base, ...(customOverrides || {}) };
    this._applySpatialGraph();
  }

  _applySpatialGraph() {
    if (!this.ctx || !this.dryGain || !this.wetGain || !this.pannerL || !this.pannerR) return;
    const active = this.processingMode !== 'direct' && this.spatialMode !== 'original';
    this._smoothParam(this.dryGain.gain, active ? 0.15 : 1.0);
    this._smoothParam(this.wetGain.gain, active ? 0.9 : 0.0);
    this._smoothParam(this.reverbGain?.gain, active ? this.spatialParams.reverb : 0.0);

    const rad = (this.spatialParams.angle * Math.PI) / 180;
    const dist = Math.max(0.6, this.spatialParams.distance);
    const y = this.spatialParams.height || 0;
    const x = Math.sin(rad) * dist;
    const z = -Math.cos(rad) * dist;

    this._smoothParam(this.pannerL.positionX, -x);
    this._smoothParam(this.pannerL.positionY, y);
    this._smoothParam(this.pannerL.positionZ, z);
    this._smoothParam(this.pannerR.positionX, x);
    this._smoothParam(this.pannerR.positionY, y);
    this._smoothParam(this.pannerR.positionZ, z);
  }

  getFrequencyData() {
    if (!this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  getOutputCapabilities() {
    const sampleRate = this.ctx?.sampleRate || 48000;
    const baseLatencyMs = this.ctx?.baseLatency ? Math.round(this.ctx.baseLatency * 1000) : null;
    const conn =
      typeof navigator !== 'undefined'
        ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
        : null;
    const effectiveType = conn?.effectiveType || '4g';
    return {
      sampleRate,
      sampleRateKhz: (sampleRate / 1000).toFixed(1),
      baseLatencyMs,
      effectiveType,
      initialized: Boolean(this.ctx),
    };
  }

  evaluateSignalPath(track) {
    const caps = this.getOutputCapabilities();
    if (!track) {
      return {
        status: 'Idle',
        sourceText: 'No track loaded',
        outputText: `AudioContext: ${caps.sampleRateKhz} kHz • System default`,
        isBitExact: false,
      };
    }

    const srcRate = track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : '44.1 kHz';
    const srcBits = track.bitDepth ? `${track.bitDepth}-bit / ` : '';
    const sourceText = `${track.codec || 'AAC'} • ${srcBits}${srcRate}${track.isLossless ? ' (Lossless)' : ' (Lossy)'}`;
    const modeLabel =
      this.processingMode === 'direct'
        ? 'Direct Bypass'
        : this.spatialMode !== 'original'
          ? 'Studio EQ + HRTF 3D'
          : this.hifiEnabled
            ? 'Studio EQ Active'
            : 'Hi-Res Mode';

    if (!track.isLossless) {
      return {
        status: 'Standard Lossy',
        sourceText,
        outputText: `${modeLabel} • AudioContext ${caps.sampleRateKhz} kHz`,
        isBitExact: false,
      };
    }

    if (track.sampleRate && caps.sampleRate >= track.sampleRate) {
      return {
        status: track.isHiRes ? 'Verified Hi-Res Source' : 'Verified Lossless Source',
        sourceText,
        outputText: `${modeLabel} • AudioContext ${caps.sampleRateKhz} kHz`,
        isBitExact: this.processingMode === 'direct' && this.spatialMode === 'original',
      };
    }

    return {
      status: 'OS Resampled',
      sourceText,
      outputText: `OS mixer resampling to ${caps.sampleRateKhz} kHz (${modeLabel})`,
      isBitExact: false,
    };
  }
}

export const hifiEngine = new HiFiAudioEngine();
