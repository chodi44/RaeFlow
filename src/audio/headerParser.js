/**
 * Client-side binary header inspector for local FLAC, WAV, MP3, and M4A/AAC files.
 * Never fakes lossless or Hi-Res metadata for lossy files.
 */
export async function inspectLocalAudioFile(file) {
  const slice = file.slice(0, 4096);
  const ab = await slice.arrayBuffer();
  const bytes = new Uint8Array(ab);
  const view = new DataView(ab);
  const name = file.name || '';
  const ext = name.split('.').pop()?.toLowerCase() || '';

  const ascii = (start, len) => {
    let s = '';
    for (let i = 0; i < len && start + i < bytes.length; i++) {
      s += String.fromCharCode(bytes[start + i]);
    }
    return s;
  };

  // FLAC ("fLaC" + STREAMINFO)
  if (ascii(0, 4) === 'fLaC' && bytes.length >= 42) {
    const b18 = bytes[18];
    const b19 = bytes[19];
    const b20 = bytes[20];
    const b21 = bytes[21];
    const sampleRate = (b18 << 12) | (b19 << 4) | (b20 >> 4);
    const channels = ((b20 >> 1) & 0x07) + 1;
    const bitDepth = (((b20 & 0x01) << 4) | (b21 >> 4)) + 1;
    const isHiRes = bitDepth >= 24 || sampleRate > 48000;
    return {
      codec: 'FLAC',
      isLossless: true,
      isHiRes,
      bitDepth,
      sampleRate,
      channels,
      qualityLabel: `FLAC • ${bitDepth}-bit / ${(sampleRate / 1000).toFixed(1)} kHz`,
    };
  }

  // WAV / RIFF PCM
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const id = ascii(offset, 4);
      const size = view.getUint32(offset + 4, true);
      if (id === 'fmt ' && offset + 24 <= bytes.length) {
        const format = view.getUint16(offset + 8, true);
        const channels = view.getUint16(offset + 10, true);
        const sampleRate = view.getUint32(offset + 12, true);
        const bitDepth = view.getUint16(offset + 22, true);
        const isPcm = format === 1 || format === 3;
        const isHiRes = isPcm && (bitDepth >= 24 || sampleRate > 48000);
        return {
          codec: isPcm ? 'WAV PCM' : 'WAV',
          isLossless: isPcm,
          isHiRes,
          bitDepth,
          sampleRate,
          channels,
          qualityLabel: isPcm
            ? `WAV PCM • ${bitDepth}-bit / ${(sampleRate / 1000).toFixed(1)} kHz`
            : 'WAV (Compressed)',
        };
      }
      offset += 8 + size + (size % 2);
    }
  }

  // MP3 / AAC / M4A (honestly lossy)
  if (ext === 'mp3' || ascii(0, 3) === 'ID3') {
    return {
      codec: 'MP3',
      isLossless: false,
      isHiRes: false,
      bitDepth: null,
      sampleRate: 44100,
      channels: 2,
      qualityLabel: 'MP3 • Local Lossy',
    };
  }

  if (ext === 'm4a' || ext === 'aac' || ascii(4, 4) === 'ftyp') {
    return {
      codec: 'AAC',
      isLossless: false,
      isHiRes: false,
      bitDepth: null,
      sampleRate: 44100,
      channels: 2,
      qualityLabel: 'AAC • Local Lossy',
    };
  }

  return {
    codec: ext.toUpperCase() || 'AUDIO',
    isLossless: false,
    isHiRes: false,
    bitDepth: null,
    sampleRate: null,
    channels: null,
    qualityLabel: `${ext.toUpperCase() || 'AUDIO'} • Local`,
  };
}
