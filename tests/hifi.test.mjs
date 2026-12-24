import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectAudioBuffer } from '../server/hifiMetadata.js';

function makeFlacHeader(sampleRate, channels, bitDepth) {
  const buf = Buffer.alloc(42);
  buf.write('fLaC', 0, 'ascii');
  buf[4] = 0x80; // Last metadata block, STREAMINFO (0)
  buf[5] = 0x00;
  buf[6] = 0x00;
  buf[7] = 34;
  // Pack sampleRate (20 bits), channels-1 (3 bits), bitDepth-1 (5 bits) at bytes 18..21
  const chMinus1 = channels - 1;
  const bpsMinus1 = bitDepth - 1;
  buf[18] = (sampleRate >> 12) & 0xff;
  buf[19] = (sampleRate >> 4) & 0xff;
  buf[20] = ((sampleRate & 0x0f) << 4) | ((chMinus1 & 0x07) << 1) | ((bpsMinus1 >> 4) & 0x01);
  buf[21] = (bpsMinus1 & 0x0f) << 4;
  return buf;
}

function makeWavHeader(sampleRate, channels, bitDepth) {
  const buf = Buffer.alloc(44);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM fmt chunk size
  buf.writeUInt16LE(1, 20);  // PCM = 1
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * (bitDepth / 8), 28);
  buf.writeUInt16LE(channels * (bitDepth / 8), 32);
  buf.writeUInt16LE(bitDepth, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(0, 40);
  return buf;
}

test('FLAC 24-bit / 192 kHz is detected as Ultra Hi-Res Lossless', () => {
  const buf = makeFlacHeader(192000, 2, 24);
  const meta = inspectAudioBuffer(buf, 'master.flac');
  assert.equal(meta.codec, 'FLAC');
  assert.equal(meta.isLossless, true);
  assert.equal(meta.isHiRes, true);
  assert.equal(meta.bitDepth, 24);
  assert.equal(meta.sampleRate, 192000);
  assert.equal(meta.qualityTier, 'Ultra Hi-Res');
});

test('WAV PCM 24-bit / 96 kHz is detected as Hi-Res Lossless', () => {
  const buf = makeWavHeader(96000, 2, 24);
  const meta = inspectAudioBuffer(buf, 'studio.wav');
  assert.equal(meta.codec, 'WAV PCM');
  assert.equal(meta.isLossless, true);
  assert.equal(meta.isHiRes, true);
  assert.equal(meta.bitDepth, 24);
  assert.equal(meta.sampleRate, 96000);
  assert.equal(meta.qualityTier, 'Hi-Res Lossless');
});

test('MP3 is honestly detected as Lossy and NEVER labeled Lossless or Hi-Res', () => {
  const buf = Buffer.alloc(64);
  buf.write('ID3', 0, 'ascii');
  const meta = inspectAudioBuffer(buf, 'fake_hires.mp3');
  assert.equal(meta.codec, 'MP3');
  assert.equal(meta.isLossless, false);
  assert.equal(meta.isHiRes, false);
});
