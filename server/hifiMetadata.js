import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Parses real binary headers from FLAC, WAV (PCM), and detects lossy MP3/AAC/OGG.
 * Never fakes lossless or Hi-Res metadata for lossy files.
 */
export function inspectAudioBuffer(buffer, filename = '') {
  if (!buffer || buffer.length < 16) {
    return {
      codec: 'UNKNOWN',
      container: path.extname(filename).replace('.', '').toUpperCase() || 'AUDIO',
      isLossless: false,
      isHiRes: false,
      bitDepth: null,
      sampleRate: null,
      channels: null,
      qualityTier: 'Standard',
    };
  }

  // 1. Check FLAC ("fLaC" magic + STREAMINFO metadata block)
  if (buffer.subarray(0, 4).toString('ascii') === 'fLaC' && buffer.length >= 42) {
    // STREAMINFO block starts at byte 4: 4-byte block header + 34-byte STREAMINFO
    // Bytes 18..20 (offset 8 + 10 = 18): sampleRate (20 bits), channels-1 (3 bits), bps-1 (5 bits)
    const b18 = buffer[18];
    const b19 = buffer[19];
    const b20 = buffer[20];
    const b21 = buffer[21];

    const sampleRate = (b18 << 12) | (b19 << 4) | (b20 >> 4);
    const channels = ((b20 >> 1) & 0x07) + 1;
    const bitDepth = (((b20 & 0x01) << 4) | (b21 >> 4)) + 1;
    const isHiRes = bitDepth >= 24 || sampleRate > 48000;

    return {
      codec: 'FLAC',
      container: 'FLAC',
      isLossless: true,
      isHiRes,
      bitDepth,
      sampleRate,
      channels,
      qualityTier:
        bitDepth >= 24 && sampleRate >= 176400
          ? 'Ultra Hi-Res'
          : isHiRes
            ? 'Hi-Res Lossless'
            : 'CD Lossless',
    };
  }

  // 2. Check WAV / RIFF PCM ("RIFF" .... "WAVE")
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const chunkId = buffer.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = buffer.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ' && offset + 24 <= buffer.length) {
        const audioFormat = buffer.readUInt16LE(offset + 8); // 1 = PCM, 3 = IEEE float
        const channels = buffer.readUInt16LE(offset + 10);
        const sampleRate = buffer.readUInt32LE(offset + 12);
        const bitDepth = buffer.readUInt16LE(offset + 22);
        const isPcm = audioFormat === 1 || audioFormat === 3;
        const isHiRes = isPcm && (bitDepth >= 24 || sampleRate > 48000);
        return {
          codec: isPcm ? 'WAV PCM' : 'WAV',
          container: 'WAV',
          isLossless: isPcm,
          isHiRes,
          bitDepth,
          sampleRate,
          channels,
          qualityTier: !isPcm
            ? 'Standard'
            : bitDepth >= 24 && sampleRate >= 176400
              ? 'Ultra Hi-Res'
              : isHiRes
                ? 'Hi-Res Lossless'
                : 'CD Lossless',
        };
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
  }

  // 3. Lossy formats (MP3, AAC/M4A, OGG) — never labeled Lossless or Hi-Res
  const ext = path.extname(filename).toLowerCase();
  const isMp3 =
    ext === '.mp3' ||
    buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);

  if (isMp3) {
    return {
      codec: 'MP3',
      container: 'MP3',
      isLossless: false,
      isHiRes: false,
      bitDepth: null,
      sampleRate: 44100,
      channels: 2,
      qualityTier: 'Standard (Lossy)',
    };
  }

  if (ext === '.m4a' || ext === '.aac' || buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return {
      codec: 'AAC',
      container: 'MP4/M4A',
      isLossless: false,
      isHiRes: false,
      bitDepth: null,
      sampleRate: 44100,
      channels: 2,
      qualityTier: 'High Quality (Lossy)',
    };
  }

  return {
    codec: ext.replace('.', '').toUpperCase() || 'AUDIO',
    container: ext.replace('.', '').toUpperCase() || 'AUDIO',
    isLossless: false,
    isHiRes: false,
    bitDepth: null,
    sampleRate: null,
    channels: null,
    qualityTier: 'Standard',
  };
}

export function inspectAudioFile(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const headerBuf = Buffer.alloc(4096);
    const bytesRead = fs.readSync(fd, headerBuf, 0, 4096, 0);
    const meta = inspectAudioBuffer(headerBuf.subarray(0, bytesRead), filePath);
    const stat = fs.statSync(filePath);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    return {
      ...meta,
      sizeBytes: stat.size,
      sha256: hash,
    };
  } finally {
    fs.closeSync(fd);
  }
}
