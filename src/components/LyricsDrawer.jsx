import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, Pause, RotateCcw, ArrowDown } from 'lucide-react';

function parseLrc(lrcText) {
  if (!lrcText) return [];
  const lines = [];
  const regex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]\s*(.*)/;
  for (const raw of lrcText.split('\n')) {
    const match = raw.match(regex);
    if (match) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const ms = match[3] ? parseInt(match[3].padEnd(3, '0'), 10) : 0;
      const time = mins * 60 + secs + ms / 1000;
      const text = match[4].trim();
      if (text) lines.push({ time, text });
    }
  }
  return lines;
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function LyricsDrawer({
  open,
  onClose,
  track,
  currentTime = 0,
  duration = 0,
  isPlaying = false,
  onTogglePlay,
  onSeek,
  fallbackCover = '',
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lyricsData, setLyricsData] = useState(null);
  const [userScrolled, setUserScrolled] = useState(false);
  const scrollContainerRef = useRef(null);
  const lineRefs = useRef({});
  const programmaticScrollRef = useRef(false);

  const fetchLyrics = useCallback(() => {
    if (!track) return;
    setLoading(true);
    setError('');
    setLyricsData(null);
    setUserScrolled(false);

    fetch(
      `/api/music/lyrics?artist=${encodeURIComponent(track.artist || '')}&title=${encodeURIComponent(track.title || '')}`
    )
      .then((r) => {
        if (!r.ok) throw new Error('Lyrics request failed');
        return r.json();
      })
      .then((data) => {
        setLyricsData(data);
      })
      .catch(() => {
        setError('Could not load lyrics. Check your connection and try again.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [track?.id, track?.artist, track?.title]);

  useEffect(() => {
    if (!open || !track) return;
    fetchLyrics();
  }, [open, track?.id, fetchLyrics]);

  const syncedLines = useMemo(() => parseLrc(lyricsData?.syncedLyrics), [lyricsData]);

  const activeIdx = useMemo(() => {
    if (!syncedLines.length) return -1;
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (currentTime >= syncedLines[i].time) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, currentTime]);

  const scrollToActiveLine = useCallback((idx) => {
    const el = lineRefs.current[idx];
    const container = scrollContainerRef.current;
    if (!el || !container) return;
    programmaticScrollRef.current = true;
    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
  }, []);

  useEffect(() => {
    if (!open || userScrolled || activeIdx < 0) return;
    scrollToActiveLine(activeIdx);
  }, [open, activeIdx, userScrolled, scrollToActiveLine]);

  const handleManualScroll = () => {
    if (programmaticScrollRef.current) return;
    if (syncedLines.length > 0 && !userScrolled) {
      setUserScrolled(true);
    }
  };

  const coverUrl = track?.coverXl || track?.cover || fallbackCover;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: '100%', opacity: 0.6 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100dvh',
            zIndex: 1002,
            background: '#06070f',
            display: 'flex',
            flexDirection: 'column',
            padding: 'calc(14px + env(safe-area-inset-top, 0px)) 18px calc(18px + env(safe-area-inset-bottom, 0px))',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {/* Artwork-coloured blurred backdrop */}
          {coverUrl && (
            <div
              style={{
                position: 'absolute',
                inset: -40,
                backgroundImage: `url(${coverUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                filter: 'blur(70px) brightness(0.36) saturate(1.4)',
                zIndex: 0,
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Small Header: artwork, title, artist, close */}
          <header
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              maxWidth: 1100,
              margin: '0 auto 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt={track?.title || 'Track'}
                  onError={(e) => {
                    if (fallbackCover) e.currentTarget.src = fallbackCover;
                  }}
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 10,
                    objectFit: 'cover',
                    flexShrink: 0,
                    border: '1px solid rgba(255,255,255,0.18)',
                  }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: '#f5f3f8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {track?.title || 'No Track Selected'}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: '#a9a6b8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {track?.artist || 'Play a song to view lyrics'}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="glass-circle-btn"
              style={{ width: 44, height: 44, flexShrink: 0 }}
              onClick={onClose}
              title="Close Lyrics"
              aria-label="Close Lyrics"
            >
              <X size={18} />
            </button>
          </header>

          {/* Main Responsive Layout: Desktop (>=900px) 2-column, Mobile stacked */}
          <div className="lyrics-layout">
            {/* Desktop Left Column: Artwork & Controls */}
            <div className="lyrics-left">
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt={track?.title || 'Artwork'}
                  onError={(e) => {
                    if (fallbackCover) e.currentTarget.src = fallbackCover;
                  }}
                  style={{
                    width: 300,
                    height: 300,
                    borderRadius: 22,
                    objectFit: 'cover',
                    boxShadow: '0 22px 60px rgba(0,0,0,0.65)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    marginBottom: 18,
                  }}
                />
              )}
              <div style={{ width: '100%', maxWidth: 320, marginBottom: 12 }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#f5f3f8', marginBottom: 4 }}>
                  {track?.title || '—'}
                </div>
                <div style={{ fontSize: 14, color: '#a9a6b8' }}>{track?.artist || '—'}</div>
              </div>
              {track && (
                <div style={{ width: '100%', maxWidth: 320 }}>
                  <div className="progress-row" style={{ marginBottom: 12 }}>
                    <span>{formatTime(currentTime)}</span>
                    <input
                      type="range"
                      className="range-slider"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={(e) => onSeek?.(parseFloat(e.target.value))}
                    />
                    <span>{formatTime(duration)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      border: '2px solid rgba(220,180,232,0.4)',
                      background: '#fff',
                      color: '#06070f',
                      display: 'inline-grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 0 28px rgba(220,180,232,0.45)',
                    }}
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={22} fill="#06070f" /> : <Play size={22} fill="#06070f" />}
                  </button>
                </div>
              )}
            </div>

            {/* Lyrics Scrollable Column */}
            <div
              ref={scrollContainerRef}
              className="lyrics-right"
              onScroll={handleManualScroll}
              onWheel={handleManualScroll}
              onTouchMove={handleManualScroll}
            >
              {!track ? (
                <div style={{ color: '#a9a6b8', fontSize: 16, paddingTop: 40 }}>
                  Play any song to view lyrics.
                </div>
              ) : loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 24 }}>
                  <div style={{ color: '#dcb4e8', fontSize: 15, fontWeight: 600 }}>
                    Loading lyrics for {track.title}...
                  </div>
                  <div className="skeleton" style={{ height: 28, width: '78%' }} />
                  <div className="skeleton" style={{ height: 28, width: '64%' }} />
                  <div className="skeleton" style={{ height: 28, width: '85%' }} />
                  <div className="skeleton" style={{ height: 28, width: '58%' }} />
                </div>
              ) : error ? (
                <div style={{ paddingTop: 40 }}>
                  <p style={{ color: '#f5f3f8', fontSize: 17, margin: '0 0 14px' }}>{error}</p>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ minHeight: 44, padding: '0 20px' }}
                    onClick={fetchLyrics}
                  >
                    <RotateCcw size={15} /> Retry
                  </button>
                </div>
              ) : syncedLines.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: '20vh 0' }}>
                  {syncedLines.map((line, idx) => {
                    const isActive = idx === activeIdx;
                    return (
                      <button
                        key={`${line.time}-${idx}`}
                        ref={(el) => {
                          lineRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => {
                          setUserScrolled(false);
                          onSeek?.(line.time);
                          scrollToActiveLine(idx);
                        }}
                        style={{
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          padding: '4px 0',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          fontSize: 'clamp(21px, 5vw, 28px)',
                          fontWeight: isActive ? 800 : 600,
                          lineHeight: 1.35,
                          color: isActive ? '#ffffff' : 'rgba(245, 243, 248, 0.36)',
                          transform: isActive ? 'scale(1.01)' : 'scale(1)',
                          transformOrigin: 'left center',
                          transition: 'color 0.2s ease, transform 0.2s ease',
                        }}
                      >
                        {line.text}
                      </button>
                    );
                  })}
                </div>
              ) : lyricsData?.plainLyrics ? (
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    textAlign: 'left',
                    fontSize: 'clamp(19px, 4.4vw, 24px)',
                    fontWeight: 600,
                    lineHeight: 1.65,
                    color: '#f5f3f8',
                    paddingBottom: 40,
                  }}
                >
                  {lyricsData.plainLyrics}
                </div>
              ) : (
                <div style={{ color: '#a9a6b8', fontSize: 18, fontWeight: 600, paddingTop: 40 }}>
                  Lyrics not available for this song
                </div>
              )}

              {/* Back to current line button when user scrolls manually */}
              {userScrolled && syncedLines.length > 0 && activeIdx >= 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setUserScrolled(false);
                    scrollToActiveLine(activeIdx);
                  }}
                  style={{
                    position: 'sticky',
                    bottom: 16,
                    marginLeft: 'auto',
                    display: 'inline-flex',
                    minHeight: 44,
                    padding: '0 18px',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
                  }}
                >
                  <ArrowDown size={15} /> Back to current line
                </button>
              )}
            </div>
          </div>

          {/* Mobile Bottom Play/Pause + Seek Bar */}
          {track && (
            <div className="lyrics-mobile-bottom">
              <div className="progress-row" style={{ marginBottom: 10 }}>
                <span>{formatTime(currentTime)}</span>
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={(e) => onSeek?.(parseFloat(e.target.value))}
                />
                <span>{formatTime(duration)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    border: '2px solid rgba(220,180,232,0.4)',
                    background: '#fff',
                    color: '#06070f',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 0 24px rgba(220,180,232,0.4)',
                  }}
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause size={21} fill="#06070f" /> : <Play size={21} fill="#06070f" />}
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
