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
  MoreHorizontal,
  Music,
} from 'lucide-react';
import VisualizerCanvas from './VisualizerCanvas';
import { TideBackground } from './TideBackground';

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
  scene = 'aurora',
  imageUrl = '',
  bassRef,
}) {
  const [tab, setTab] = useState('song'); // 'song' | 'wave' | 'queue'
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('default');
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [currentTrack?.id, currentTrack?.coverXl, currentTrack?.cover]);

  const realFormatLabel = currentTrack?.isHiRes
    ? currentTrack.qualityLabel || 'HI-RES FLAC'
    : currentTrack?.isLossless
      ? 'LOSSLESS'
      : currentTrack?.isFullTrack
        ? '320K AAC'
        : '30s PREVIEW';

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
            background: '#06070f',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'calc(12px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px))',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {/* Live WebGL Shader Background (Animated Song Photo / Mood Scene) */}
          <TideBackground scene={scene} imageUrl={imageUrl} bassRef={bassRef} dim={0.3} />

          {/* Top Bar — uniform 40px height */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              maxWidth: 980,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <button
              className="glass-circle-btn"
              style={{ width: 40, height: 40, flexShrink: 0 }}
              onClick={onClose}
              title="Minimize (Swipe down)"
            >
              <Minimize2 size={17} />
            </button>

            <div
              style={{
                height: 40,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: 3,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.16)',
              }}
            >
              <button
                className={`filter-pill ${tab === 'song' ? 'active' : ''}`}
                style={{ height: 32, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setTab('song')}
              >
                Song
              </button>
              <button
                className={`filter-pill ${tab === 'vinyl' ? 'active' : ''}`}
                style={{ height: 32, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setTab('vinyl')}
              >
                Vinyl
              </button>
              <button
                className={`filter-pill ${tab === 'wave' ? 'active' : ''}`}
                style={{ height: 32, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setTab('wave')}
              >
                Wave
              </button>
              <button
                className={`filter-pill ${tab === 'queue' ? 'active' : ''}`}
                style={{ height: 32, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setTab('queue')}
              >
                Queue ({Math.max(0, queue.length - queueIndex - 1)})
              </button>
            </div>

            <button
              className="glass-circle-btn"
              style={{ width: 40, height: 40, flexShrink: 0 }}
              onClick={() => onOpenAddMenu(currentTrack)}
              title="Add to My List"
            >
              <ListPlus size={17} />
            </button>
          </div>

          {/* Main Responsive Layout: stacked on mobile (<900px), 2-col on desktop (>=900px) */}
          <div className="fp-layout">
            <div className="fp-left">
              {tab === 'song' ? (
                (currentTrack.coverXl || currentTrack.cover) && !artFailed ? (
                  <motion.img
                    key={currentTrack.id}
                    src={currentTrack.coverXl || currentTrack.cover}
                    alt={currentTrack.title}
                    onError={() => setArtFailed(true)}
                    className={`fp-art ${isPlaying ? 'float-art' : ''}`}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.25}
                    onDragEnd={(_e, info) => {
                      if (info.offset.x < -60) onNext();
                      else if (info.offset.x > 60) onPrev();
                    }}
                    style={{
                      borderRadius: 22,
                      objectFit: 'cover',
                      border: '1px solid rgba(255,255,255,0.24)',
                      boxShadow: '0 22px 60px rgba(0,0,0,0.6)',
                      cursor: 'grab',
                    }}
                  />
                ) : (
                  <motion.div
                    className={`fp-art ${isPlaying ? 'float-art' : ''}`}
                    style={{
                      borderRadius: 22,
                      background: 'linear-gradient(135deg, rgba(220,180,232,0.32), rgba(56,189,248,0.26))',
                      border: '1px solid rgba(255,255,255,0.22)',
                      boxShadow: '0 22px 60px rgba(0,0,0,0.6)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Music size={64} color="#f5f3f8" />
                  </motion.div>
                )
              ) : tab === 'vinyl' ? (
                <div className={`vinyl-disc fp-art ${isPlaying ? 'spinning' : ''}`}>
                  {currentTrack.coverXl || currentTrack.cover ? (
                    <img
                      src={currentTrack.coverXl || currentTrack.cover}
                      alt={currentTrack.title}
                      onError={(e) => {
                        e.currentTarget.src = fallbackCover;
                      }}
                      className="vinyl-label"
                    />
                  ) : (
                    <div
                      className="vinyl-label"
                      style={{
                        background: 'linear-gradient(135deg, #dcb4e8, #93c5fd)',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <Music size={34} color="#06070f" />
                    </div>
                  )}
                  <div className="vinyl-spindle" />
                </div>
              ) : tab === 'wave' ? (
                <div style={{ width: '100%' }}>
                  <VisualizerCanvas isPlaying={isPlaying} height={190} />
                </div>
              ) : (
                <div
                  style={{
                    width: '100%',
                    maxHeight: 240,
                    overflowY: 'auto',
                    textAlign: 'left',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 16,
                    padding: 10,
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
            </div>

            <div className="fp-right">
              {/* Song Info: Title -> Artist (1 line) -> Real Stream Format Badge */}
              <div style={{ width: '100%', textAlign: 'center', marginBottom: 12 }}>
                <h2
                  style={{
                    margin: '0 0 3px',
                    fontSize: 21,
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
                    fontSize: 13.5,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginBottom: 8,
                  }}
                >
                  {currentTrack.artist}
                </div>
                <span className="hifi-pill">{realFormatLabel}</span>
              </div>

              {/* Seek Bar */}
              <div className="progress-row" style={{ width: '100%', maxWidth: '100%', marginBottom: 12 }}>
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

              {/* Transport Controls */}
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, marginBottom: 14 }}>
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
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.22)',
                    background: '#dcb4e8',
                    color: '#06070f',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 0 34px rgba(220, 180, 232, 0.5)',
                  }}
                >
                  {isPlaying ? <Pause size={25} fill="#06070f" /> : <Play size={25} fill="#06070f" />}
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

              {/* Single 4-Button Action Row: Like, Lyrics, EQ, More */}
              <div
                style={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, flexDirection: 'column', gap: 3, padding: '6px 4px', fontSize: 11, justifyContent: 'center' }}
                  onClick={() => onToggleLike(currentTrack)}
                >
                  <Heart size={16} fill={isLiked ? '#dcb4e8' : 'none'} color={isLiked ? '#dcb4e8' : '#f5f3f8'} />
                  <span>{isLiked ? 'Liked' : 'Like'}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, flexDirection: 'column', gap: 3, padding: '6px 4px', fontSize: 11, justifyContent: 'center' }}
                  onClick={() => {
                    onClose();
                    onOpenLyrics();
                  }}
                >
                  <Mic2 size={16} />
                  <span>Lyrics</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, flexDirection: 'column', gap: 3, padding: '6px 4px', fontSize: 11, justifyContent: 'center' }}
                  onClick={() => {
                    onClose();
                    onOpenHiFi();
                  }}
                >
                  <Sliders size={16} />
                  <span>EQ</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 44, flexDirection: 'column', gap: 3, padding: '6px 4px', fontSize: 11, justifyContent: 'center' }}
                  onClick={() => setShowMoreSheet(true)}
                >
                  <MoreHorizontal size={16} />
                  <span>More</span>
                </button>
              </div>

              {/* Desktop (>=900px) Volume & Output Speaker under controls */}
              <div className="fp-desktop-audio">
                <button className="icon-btn" onClick={onToggleMute} title="Mute">
                  {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                />
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
                  <Speaker size={15} color="rgba(255,255,255,0.65)" />
                  <select
                    value={selectedDevice}
                    onChange={(e) => handleDeviceChange(e.target.value)}
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      color: '#f5f3f8',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 999,
                      padding: '6px 10px',
                      fontSize: 12,
                      maxWidth: 160,
                    }}
                  >
                    {devices.length === 0 ? (
                      <option value="default" style={{ background: '#12101e' }}>Default Speaker</option>
                    ) : (
                      devices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId} style={{ background: '#12101e' }}>
                          {d.label || `Speaker ${i + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* More Bottom Sheet: Download, Sleep timer, Speed, Volume, Output speaker */}
          {showMoreSheet && (
            <div className="bottom-sheet-backdrop" style={{ zIndex: 1005 }} onClick={() => setShowMoreSheet(false)}>
              <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-handle" />
                <h4 style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 700 }}>Playback Options</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button type="button" className="sheet-item" onClick={() => onDownload(currentTrack)}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <Download size={16} color={isDownloaded ? '#34d399' : '#f5f3f8'} />
                      Download
                    </span>
                    <span style={{ fontSize: 12, color: isDownloaded ? '#34d399' : 'var(--text-muted)' }}>
                      {isDownloaded ? 'Saved offline' : 'Save'}
                    </span>
                  </button>
                  <button type="button" className="sheet-item" onClick={onCycleSleepTimer}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <Moon size={16} />
                      Sleep timer
                    </span>
                    <span style={{ fontSize: 12, color: sleepMinutesLeft ? '#dcb4e8' : 'var(--text-muted)' }}>
                      {sleepMinutesLeft ? `${sleepMinutesLeft} min` : 'Off'}
                    </span>
                  </button>
                  <button type="button" className="sheet-item" onClick={onCyclePlaybackRate}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <Gauge size={16} />
                      Speed
                    </span>
                    <span style={{ fontSize: 12, color: '#dcb4e8' }}>{playbackRate}x</span>
                  </button>
                  <div className="sheet-item" style={{ cursor: 'default' }}>
                    <button className="icon-btn" style={{ padding: 0 }} onClick={onToggleMute} title="Mute">
                      {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                    <input
                      type="range"
                      className="range-slider"
                      min={0}
                      max={1}
                      step={0.01}
                      value={muted ? 0 : volume}
                      onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                    />
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 34, textAlign: 'right' }}>
                      {Math.round((muted ? 0 : volume) * 100)}%
                    </span>
                  </div>
                  <div className="sheet-item" style={{ cursor: 'default' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <Speaker size={16} />
                      Output speaker
                    </span>
                    <select
                      value={selectedDevice}
                      onChange={(e) => handleDeviceChange(e.target.value)}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        color: '#f5f3f8',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: 999,
                        padding: '6px 10px',
                        fontSize: 12,
                        maxWidth: 160,
                      }}
                    >
                      {devices.length === 0 ? (
                        <option value="default" style={{ background: '#12101e' }}>Default Speaker</option>
                      ) : (
                        devices.map((d, i) => (
                          <option key={d.deviceId || i} value={d.deviceId} style={{ background: '#12101e' }}>
                            {d.label || `Speaker ${i + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
