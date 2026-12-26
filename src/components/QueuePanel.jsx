import React from 'react';
import { ListOrdered, Play, Trash2, Sparkles } from 'lucide-react';

export default function QueuePanel({
  queue,
  queueIndex,
  currentTrack,
  recommendedTracks,
  onSelectQueueIndex,
  onRemoveFromQueue,
  onPlayRecommended,
  onSaveQueueAsPlaylist,
  onClearQueue,
  fallbackCover,
}) {
  const upNext = queue.slice(queueIndex + 1);

  return (
    <aside className="queue-panel">
      <div style={{ padding: '18px 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
          <ListOrdered size={17} color="#dcb4e8" />
          <span>Queue & Up Next</span>
        </div>
        {queue.length > 0 && (
          <div style={{ display: 'flex', gap: 4 }}>
            {onSaveQueueAsPlaylist && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={onSaveQueueAsPlaylist}
                title="Save Queue as Playlist"
              >
                Save
              </button>
            )}
            {onClearQueue && (
              <button
                type="button"
                className="icon-btn"
                style={{ padding: 4 }}
                onClick={onClearQueue}
                title="Clear Queue"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {currentTrack && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              Now Playing
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: 10,
                borderRadius: 14,
                background: 'linear-gradient(135deg, rgba(139,92,246,0.22), rgba(236,72,153,0.16))',
                border: '1px solid rgba(167,139,250,0.4)',
              }}
            >
              <img
                src={currentTrack.cover || fallbackCover}
                alt={currentTrack.title}
                onError={(e) => { e.currentTarget.src = fallbackCover; }}
                style={{ width: 46, height: 46, borderRadius: 10, objectFit: 'cover' }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="track-title" style={{ fontSize: 13.5, color: '#fff' }}>{currentTrack.title}</div>
                <div className="track-artist" style={{ fontSize: 11.5 }}>{currentTrack.artist}</div>
              </div>
            </div>
          </div>
        )}

        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
            Up Next ({upNext.length})
          </div>
          {upNext.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.45)', padding: '6px 4px' }}>
              Play any playlist or mix to fill your queue.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {upNext.slice(0, 12).map((t, offset) => {
                const realIdx = queueIndex + 1 + offset;
                return (
                  <div
                    key={`${t.id}-${realIdx}`}
                    onClick={() => onSelectQueueIndex(realIdx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '7px 8px',
                      borderRadius: 11,
                      background: 'rgba(255,255,255,0.04)',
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
                      <div className="track-title" style={{ fontSize: 12.5 }}>{t.title}</div>
                      <div className="track-artist" style={{ fontSize: 11 }}>{t.artist}</div>
                    </div>
                    <button
                      className="icon-btn"
                      style={{ padding: 4 }}
                      title="Remove from queue"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFromQueue(realIdx);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {recommendedTracks.length > 0 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#fcd34d', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              <Sparkles size={12} /> Recommended For You
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {recommendedTracks.slice(0, 5).map((t) => (
                <div
                  key={`rec-${t.id}`}
                  onClick={() => onPlayRecommended(t, recommendedTracks)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    padding: '7px 8px',
                    borderRadius: 11,
                    background: 'rgba(255,255,255,0.04)',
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
                    <div className="track-title" style={{ fontSize: 12.5 }}>{t.title}</div>
                    <div className="track-artist" style={{ fontSize: 11 }}>{t.artist}</div>
                  </div>
                  <Play size={13} color="rgba(255,255,255,0.7)" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
