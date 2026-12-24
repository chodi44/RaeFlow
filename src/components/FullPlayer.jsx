import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Minimize2,
  ListPlus,
  Heart,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Mic2,
  Sliders,
  Volume2,
  VolumeX,
  Speaker,
  Moon,
  Gauge,
  Download,
  ListOrdered,
  Trash2,
} from 'lucide-react';
import VisualizerCanvas from './VisualizerCanvas';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function FullPlayer({
  open,
  onClose,
  currentTrack,
  isPlaying,
  onTogglePlay,
  onPrev,
  onNext,
  currentTime,
  duration,
  onSeek,
  shuffle,
  onToggleShuffle,
  repeatMode,
  onCycleRepeat,
  isLiked,
  onToggleLike,
  onOpenAddMenu,
  onOpenLyrics,
  onOpenHiFi,
  hifiEnabled,
  onToggleHiFi,
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
  audioRef,
  fallbackCover,
  sleepMinutesLeft,
  onCycleSleepTimer,
  playbackRate,
  onCyclePlaybackRate,
  onDownload,
  isDownloaded,
  queue = [],
  queueIndex = -1,
  onSelectQueueIndex,
  onRemoveFromQueue,
}) {
  const [tab, setTab] = useState('song'); // 'song' | 'wave' | 'queue'
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('default');

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const outputs = list.filter((d) => d.kind === 'audiooutput');
        setDevices(outputs);
      })
      .catch(() => {});
  }, [open]);

  const handleDeviceChange = async (deviceId) => {
    setSelectedDevice(deviceId);
    if (audioRef.current && typeof audioRef.current.setSinkId === 'function') {
      try {
        await audioRef.current.setSinkId(deviceId);
      } catch {
        // Ignore if browser restricts sinkId
      }
    }
  };

  return (
    <AnimatePresence>
      {open && currentTrack && (
        <motion.div
          initial={{ y: '100%', opacity: 0.5 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDragEnd={(_e, info) => {
            if (info.offset.y > 110 || info.velocity.y > 450) {
              onClose();
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100dvh',
            zIndex: 999,
            background: '#090812',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(20px + env(safe-area-inset-bottom, 0px))',
            overflowY: 'auto',
            overflowX: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {/* Blurred Album Art Backdrop */}
          <div
            style={{
              position: 'absolute',
              inset: -40,
              backgroundImage: `url(${currentTrack.coverXl || currentTrack.cover || fallbackCover})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(65px) brightness(0.4) saturate(1.45)',
              zIndex: 0,
              pointerEvents: 'none',
            }}
          />

          {/* Top Bar */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              maxWidth: 640,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <button className="glass-circle-btn" onClick={onClose} title="Minimize (Swipe down)">
              <Minimize2 size={18} />
            </button>

            <div
              style={{
                display: 'flex',
                gap: 6,
                padding: 4,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.16)',
              }}
            >
              <button
                className={`filter-pill ${tab === 'song' ? 'active' : ''}`}
                style={{ padding: '5px 14px', fontSize: 12 }}
                onClick={() => setTab('song')}
              >
                Song
              </button>
              <button
                className={`filter-pill ${tab === 'wave' ? 'active' : ''}`}
                style={{ padding: '5px 14px', fontSize: 12 }}
                onClick={() => setTab('wave')}
              >
                Hi-Fi Wave
              </button>
              <button
                className={`filter-pill ${tab === 'queue' ? 'active' : ''}`}
                style={{ padding: '5px 14px', fontSize: 12 }}
                onClick={() => setTab('queue')}
              >
                Queue ({Math.max(0, queue.length - queueIndex - 1)})
              </button>
            </div>

            <button className="glass-circle-btn" onClick={() => onOpenAddMenu(currentTrack)} title="Add to My List">
              <ListPlus size={18} />
            </button>
          </div>

          {/* Center Artwork / Visualizer */}
          <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', width: '100%', maxWidth: 460, margin: '12px 0' }}>
            {tab === 'song' ? (
              <motion.img
                src={currentTrack.coverXl || currentTrack.cover || fallbackCover}
                alt={currentTrack.title}
                onError={(e) => { e.currentTarget.src = fallbackCover; }}
                className={isPlaying ? 'float-art' : ''}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.25}
                onDragEnd={(_e, info) => {
                  if (info.offset.x < -60) onNext();
                  else if (info.offset.x > 60) onPrev();
                }}
                style={{
                  width: 'min(260px, 66vw)',
                  height: 'min(260px, 66vw)',
                  borderRadius: 24,
                  objectFit: 'cover',
                  border: '1px solid rgba(255,255,255,0.24)',
                  boxShadow: '0 24px 65px rgba(0,0,0,0.65)',
                  marginBottom: 16,
                  cursor: 'grab',
                }}
              />
            ) : tab === 'wave' ? (
              <div style={{ marginBottom: 18 }}>
                <VisualizerCanvas isPlaying={isPlaying} height={190} />
              </div>
            ) : (
              <div
                style={{
                  maxHeight: 240,
                  overflowY: 'auto',
                  textAlign: 'left',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 16,
                  padding: 10,
                  marginBottom: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {queue.slice(queueIndex + 1).length === 0 ? (
                  <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', padding: 12, textAlign: 'center' }}>
                    Queue is empty. Play any playlist or mix!
                  </div>
                ) : (
                  queue.slice(queueIndex + 1).map((t, offset) => {
                    const realIdx = queueIndex + 1 + offset;
                    return (
                      <div
                        key={`${t.id}-${realIdx}`}
                        onClick={() => onSelectQueueIndex?.(realIdx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '7px 8px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.05)',
                          cursor: 'pointer',
                        }}
                      >
                        <img
                          src={t.cover || fallbackCover}
                          alt={t.title}
                          onError={(e) => { e.currentTarget.src = fallbackCover; }}
                          style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="track-title" style={{ fontSize: 13 }}>{t.title}</div>
                          <div className="track-artist" style={{ fontSize: 11 }}>{t.artist}</div>
                        </div>
                        <button
                          className="icon-btn"
                          style={{ padding: 4 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveFromQueue?.(realIdx);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <button
                className="hifi-pill"
                style={{ cursor: 'pointer' }}
                onClick={onToggleHiFi}
                title="Toggle Hi-Fi DSP"
              >
                {hifiEnabled ? currentTrack.qualityLabel || 'HI-FI DSP ON' : 'STANDARD'}
              </button>
            </div>

            <h2
              style={{
                margin: '6px 0 4px',
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {currentTrack.title}
            </h2>
            <div
              style={{
                color: 'rgba(255,255,255,0.72)',
                fontSize: 14,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {currentTrack.artist}
            </div>
          </div>

          {/* Bottom Controls */}
          <div style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 480, minWidth: 0 }}>
            <div className="progress-row" style={{ width: '100%', maxWidth: '100%', marginBottom: 14 }}>
              <span>{formatTime(currentTime)}</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
              />
              <span>{formatTime(duration)}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, marginBottom: 18 }}>
              <button className={`icon-btn ${shuffle ? 'active' : ''}`} onClick={onToggleShuffle} title="Shuffle">
                <Shuffle size={19} />
              </button>
              <button className="glass-circle-btn" onClick={onPrev} title="Previous">
                <SkipBack size={19} />
              </button>
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={onTogglePlay}
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  border: '4px solid rgba(255,255,255,0.22)',
                  background: '#fff',
                  color: '#090812',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 0 40px rgba(236, 72, 153, 0.55)',
                }}
              >
                {isPlaying ? <Pause size={26} fill="#090812" /> : <Play size={26} fill="#090812" />}
              </motion.button>
              <button className="glass-circle-btn" onClick={onNext} title="Next">
                <SkipForward size={19} />
              </button>
              <button
                className={`icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
                onClick={onCycleRepeat}
                title={`Repeat: ${repeatMode}`}
              >
                <Repeat size={19} />
                {repeatMode === 'one' && <span style={{ fontSize: 10, marginLeft: 2, fontWeight: 800 }}>1</span>}
              </button>
            </div>

            {/* Quick Action Bar: Like, Lyrics, EQ, Volume, Output Device */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => onToggleLike(currentTrack)}
              >
                <Heart size={14} fill={isLiked ? '#f472b6' : 'none'} color={isLiked ? '#f472b6' : '#fff'} />
                {isLiked ? 'Liked' : 'Like'}
              </button>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => {
                  onClose();
                  onOpenLyrics();
                }}
              >
                <Mic2 size={14} /> Lyrics
              </button>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => {
                  onClose();
                  onOpenHiFi();
                }}
              >
                <Sliders size={14} /> Hi-Fi EQ
              </button>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => onDownload(currentTrack)}
                title="Download for offline"
              >
                <Download size={14} color={isDownloaded ? '#34d399' : '#fff'} />
                {isDownloaded ? 'Saved' : 'Download'}
              </button>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={onCycleSleepTimer}
                title="Sleep Timer"
              >
                <Moon size={14} /> {sleepMinutesLeft ? `${sleepMinutesLeft}m` : 'Sleep'}
              </button>
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={onCyclePlaybackRate}
                title="Playback Speed"
              >
                <Gauge size={14} /> {playbackRate}x
              </button>
              <button className="icon-btn" onClick={onToggleMute} title="Mute">
                {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <input
                type="range"
                className="range-slider"
                style={{ maxWidth: 80 }}
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              />
              {devices.length > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Speaker size={14} color="rgba(255,255,255,0.6)" />
                  <select
                    value={selectedDevice}
                    onChange={(e) => handleDeviceChange(e.target.value)}
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 999,
                      padding: '4px 10px',
                      fontSize: 11.5,
                      maxWidth: 130,
                    }}
                  >
                    {devices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId} style={{ background: '#12101e' }}>
                        {d.label || `Speaker ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
