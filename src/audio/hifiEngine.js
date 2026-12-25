export const EQ_BANDS = [
  { freq: 32, label: '32' },
  { freq: 64, label: '64' },
  { freq: 125, label: '125' },
  { freq: 250, label: '250' },
  { freq: 500, label: '500' },
  { freq: 1000, label: '1K' },
  { freq: 2000, label: '2K' },
  { freq: 4000, label: '4K' },
  { freq: 8000, label: '8K' },
  { freq: 16000, label: '16K' },
];

export const EQ_PRESETS = {
  'Hi-Fi Studio': [3.5, 2.5, 1.0, 0, -0.5, 0, 1.5, 2.5, 3.0, 2.5],
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6.5, 5.5, 4.0, 2.0, 0.5, 0, 0, 0.5, 1.0, 1.0],
  'Vocal Clarity': [-2.0, -1.5, 0, 1.5, 3.5, 4.5, 4.0, 2.5, 1.0, 0],
  Electronic: [5.0, 4.0, 2.0, 0, -1.5, 0, 1.5, 3.5, 4.5, 4.0],
  'Late Night': [2.5, 1.5, 0, -1.0, 0, 1.0, 1.5, 1.0, 0.5, 0],
};

class HiFiAudioEngine {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.filters = [];
    this.compressor = null;
    this.analyser = null;
    this.masterGain = null;
    this.hifiEnabled = true;
    this.gains = [...EQ_PRESETS['Hi-Fi Studio']];
    this.freqData = null;
  }

  init(audioEl) {
    if (!audioEl || this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.source = this.ctx.createMediaElementSource(audioEl);
    } catch {
      this.ctx = null;
      return;
    }

    this.filters = EQ_BANDS.map((band, idx) => {
      const filter = this.ctx.createBiquadFilter();
      if (idx === 0) filter.type = 'lowshelf';
      else if (idx === EQ_BANDS.length - 1) filter.type = 'highshelf';
      else filter.type = 'peaking';
      filter.frequency.value = band.freq;
      filter.Q.value = 1.2;
      filter.gain.value = this.hifiEnabled ? this.gains[idx] : 0;
      return filter;
    });

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 24;
    this.compressor.ratio.value = 3;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.2;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    // Chain: source -> filters -> compressor -> analyser -> masterGain -> destination
    let node = this.source;
    for (const filter of this.filters) {
      node.connect(filter);
      node = filter;
    }
    node.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  setHiFiMode(enabled) {
    this.hifiEnabled = enabled;
    this.filters.forEach((f, idx) => {
      f.gain.value = enabled ? this.gains[idx] : 0;
    });
    if (this.compressor) {
      this.compressor.ratio.value = enabled ? 3 : 1;
    }
  }

  setBandGain(index, db) {
    this.gains[index] = db;
    if (this.filters[index] && this.hifiEnabled) {
      this.filters[index].gain.value = db;
    }
  }

  applyPreset(gainsArray) {
    this.gains = [...gainsArray];
    this.filters.forEach((f, idx) => {
      f.gain.value = this.hifiEnabled ? this.gains[idx] : 0;
    });
  }

  getFrequencyData() {
    if (!this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  getOutputCapabilities() {
    const sampleRate = this.ctx?.sampleRate || 48000;
    const baseLatencyMs = this.ctx?.baseLatency ? Math.round(this.ctx.baseLatency * 1000) : null;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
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
        outputText: `OS / DAC: ${caps.sampleRateKhz} kHz`,
        isBitExact: false,
      };
    }

    const srcRate = track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : '44.1 kHz';
    const srcBits = track.bitDepth ? `${track.bitDepth}-bit / ` : '';
    const sourceText = `${track.codec || 'AAC'} • ${srcBits}${srcRate}${track.isLossless ? ' (Lossless)' : ' (Lossy)'}`;

    if (!track.isLossless) {
      return {
        status: 'Standard Lossy',
        sourceText,
        outputText: `Output: ${caps.sampleRateKhz} kHz (${this.hifiEnabled ? 'Hi-Fi DSP' : 'Direct'})`,
        isBitExact: false,
      };
    }

    if (track.sampleRate && caps.sampleRate >= track.sampleRate) {
      return {
        status: track.isHiRes ? 'Verified Hi-Res' : 'Verified Lossless',
        sourceText,
        outputText: `Output: ${caps.sampleRateKhz} kHz (Native Rate Match)`,
        isBitExact: !this.hifiEnabled,
      };
    }

    return {
      status: 'OS Resampled',
      sourceText,
      outputText: `OS mixer resampling to ${caps.sampleRateKhz} kHz`,
      isBitExact: false,
    };
  }
}

export const hifiEngine = new HiFiAudioEngine();
