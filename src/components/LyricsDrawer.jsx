import React, { useEffect, useMemo, useState } from 'react';
import { X, Mic2 } from 'lucide-react';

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

export default function LyricsDrawer({ open, onClose, track, currentTime }) {
  const [loading, setLoading] = useState(false);
  const [lyricsData, setLyricsData] = useState(null);

  useEffect(() => {
    if (!open || !track) return;
    let cancelled = false;
    setLoading(true);
    setLyricsData(null);

    fetch(
      `/api/music/lyrics?artist=${encodeURIComponent(track.artist)}&title=${encodeURIComponent(track.title)}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setLyricsData(data);
      })
      .catch(() => {
        if (!cancelled) setLyricsData({ found: false });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, track?.id]);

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

  if (!open) return null;

  return (
    <aside className="drawer-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Mic2 size={18} color="#34d399" />
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Live Lyrics</h3>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close">
          <X size={18} />
        </button>
      </div>

      {!track ? (
        <div style={{ color: '#9ca3af', fontSize: 13.5 }}>Play any track to view synced lyrics.</div>
      ) : loading ? (
        <div style={{ color: '#9ca3af', fontSize: 13.5 }}>Fetching lyrics for {track.title}...</div>
      ) : syncedLines.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 24 }}>
          {syncedLines.map((line, idx) => (
            <div
              key={`${line.time}-${idx}`}
              style={{
                fontSize: idx === activeIdx ? 18 : 14.5,
                fontWeight: idx === activeIdx ? 700 : 500,
                color: idx === activeIdx ? '#34d399' : idx < activeIdx ? '#6b7280' : '#d1d5db',
                transition: 'all 0.2s ease',
                lineHeight: 1.45,
              }}
            >
              {line.text}
            </div>
          ))}
        </div>
      ) : lyricsData?.plainLyrics ? (
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            fontFamily: 'Inter, sans-serif',
            fontSize: 14,
            lineHeight: 1.65,
            color: '#d1d5db',
            margin: 0,
          }}
        >
          {lyricsData.plainLyrics}
        </pre>
      ) : (
        <div style={{ color: '#9ca3af', fontSize: 13.5 }}>
          Lyrics are not available for “{track.title}”. Try another track!
        </div>
      )}
    </aside>
  );
}
