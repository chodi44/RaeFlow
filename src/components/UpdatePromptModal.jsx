import React from 'react';
import { Download, Sparkles, X } from 'lucide-react';

export default function UpdatePromptModal({
  updateInfo,
  autoContentUpdate,
  onToggleAutoContentUpdate,
  onUpdateNow,
  onDismiss,
}) {
  if (!updateInfo) return null;

  const bullets = String(updateInfo.appReleaseNotes || '')
    .split(/\n|•|,/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(6, 7, 15, 0.78)',
        backdropFilter: 'blur(14px)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
      }}
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 380,
          borderRadius: 24,
          padding: '24px 22px',
          background: 'rgba(14, 15, 28, 0.96)',
          border: '1px solid rgba(220, 180, 232, 0.3)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          color: '#f5f3f8',
          textAlign: 'center',
          position: 'relative',
        }}
      >
        <button
          type="button"
          className="icon-btn"
          onClick={onDismiss}
          style={{ position: 'absolute', top: 14, right: 14 }}
          aria-label="Close update dialog"
        >
          <X size={18} />
        </button>

        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.14em', color: '#DCB4E8', marginBottom: 6 }}>
          RAEFLOW
        </div>
        <h3 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>Update Available</h3>
        <div
          style={{
            display: 'inline-block',
            padding: '4px 12px',
            borderRadius: 999,
            background: 'rgba(220, 180, 232, 0.14)',
            border: '1px solid rgba(220, 180, 232, 0.28)',
            fontSize: 13,
            fontWeight: 700,
            marginBottom: 14,
          }}
        >
          {updateInfo.currentAppVersion} → {updateInfo.latestAppVersion}
        </div>

        {bullets.length > 0 && (
          <ul
            style={{
              textAlign: 'left',
              margin: '0 0 18px',
              paddingLeft: 18,
              fontSize: 13.5,
              color: 'rgba(245, 243, 248, 0.82)',
              lineHeight: 1.65,
            }}
          >
            {bullets.slice(0, 5).map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="btn-primary"
            onClick={onUpdateNow}
            style={{
              minHeight: 46,
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
              color: '#06070f',
              fontWeight: 700,
            }}
          >
            <Download size={16} /> Update Now
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onDismiss}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            Later
          </button>
        </div>

        <div
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 12.5,
            color: 'rgba(245, 243, 248, 0.78)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} color="#DCB4E8" /> Automatic Content Updates
          </span>
          <button
            type="button"
            onClick={onToggleAutoContentUpdate}
            style={{
              border: '1px solid rgba(220,180,232,0.35)',
              background: autoContentUpdate ? 'rgba(220,180,232,0.25)' : 'rgba(255,255,255,0.06)',
              color: autoContentUpdate ? '#DCB4E8' : 'rgba(255,255,255,0.6)',
              borderRadius: 999,
              padding: '4px 12px',
              fontWeight: 700,
              fontSize: 11.5,
              cursor: 'pointer',
            }}
          >
            {autoContentUpdate ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
}
