import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Disc3, Music, Sparkles, Radio, Sliders } from 'lucide-react';
import { TIDEWAVE_ALBUMS } from '../data/tidewaveAlbums';
import NativeDownloadsView from './NativeDownloadsView';

function LandingCover({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        style={{
          width: '100%',
          aspectRatio: '1 / 1',
          borderRadius: 12,
          background: 'linear-gradient(135deg, rgba(220,180,232,0.32), rgba(56,189,248,0.22))',
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'grid',
          placeItems: 'center',
          marginBottom: 8,
        }}
      >
        <Music size={26} color="#f5f3f8" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{
        width: '100%',
        aspectRatio: '1 / 1',
        borderRadius: 12,
        objectFit: 'cover',
        display: 'block',
        marginBottom: 8,
      }}
    />
  );
}

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Made for you',
    desc: 'Personal mixes and smart shuffle shaped by the artists you love.',
  },
  {
    icon: Radio,
    title: 'Live rooms',
    desc: 'Listen together in 3D concert, garden, and sky rooms with friends.',
  },
  {
    icon: Sliders,
    title: 'Sound your way',
    desc: '10-band Hi-Res EQ, synced lyrics, and live reactive backgrounds.',
  },
];

export default function LandingPage({
  onPlayAlbum,
  onChangeAlbumShader,
  onLogin,
  onSignup,
  onJoinGuestRoom,
  onOpenDownloads,
  trendingTracks = [],
  onPlayTrendingTrack,
}) {
  return (
    <div
      style={{
        position: 'relative',
        zIndex: 5,
        width: '100%',
        minHeight: '100dvh',
        color: '#f5f3f8',
        display: 'flex',
        flexDirection: 'column',
        background:
          'linear-gradient(180deg, rgba(6,7,15,0.16) 0%, rgba(6,7,15,0.52) 55%, rgba(6,7,15,0.92) 100%)',
      }}
    >
      {/* Header: logo and name on left, Log in on right */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          padding: '12px clamp(16px, 5vw, 48px)',
          background: 'rgba(6, 7, 15, 0.45)',
          backdropFilter: 'blur(18px)',
          borderBottom: '1px solid rgba(220, 180, 232, 0.14)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 1100,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <Disc3 size={22} color="#DCB4E8" />
            <span style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>RaeFlow</span>
          </div>

          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 40, padding: '8px 16px', fontSize: 13, whiteSpace: 'nowrap' }}
            onClick={onLogin}
          >
            Log in
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div
        style={{
          width: '100%',
          maxWidth: 1100,
          margin: '0 auto',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '28px 18px 36px',
          gap: 32,
        }}
      >
        {/* Hero */}
        <div className="tw-hero-grid">
          <motion.div
            className="tw-hero-copy"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <h1
              style={{
                margin: '0 0 14px',
                fontSize: 'clamp(34px, 6.2vw, 56px)',
                fontWeight: 800,
                letterSpacing: '-0.035em',
                lineHeight: 1.06,
                textShadow: '0 4px 28px rgba(6,7,15,0.8)',
              }}
            >
              Music that changes the world around it
            </h1>
            <p
              style={{
                margin: '0 0 24px',
                fontSize: 'clamp(15px, 2.2vw, 18px)',
                color: 'rgba(245, 243, 248, 0.78)',
                lineHeight: 1.5,
              }}
            >
              Hi-Res streaming, live 3D rooms, and visuals that move with every beat.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                style={{
                  minHeight: 48,
                  padding: '13px 28px',
                  fontSize: 15,
                  background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
                  color: '#06070f',
                  fontWeight: 700,
                }}
                onClick={onSignup}
              >
                Sign up free
              </button>
              {onJoinGuestRoom && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 48, padding: '12px 20px', fontSize: 14.5 }}
                  onClick={onJoinGuestRoom}
                >
                  <Radio size={16} /> Join Room as Guest
                </button>
              )}
            </div>
          </motion.div>

          {/* Peeking Albums */}
          <div className="tw-hero-albums">
            {TIDEWAVE_ALBUMS.map((alb, i) => (
              <button
                key={alb.id}
                type="button"
                className="tw-album-peek"
                onMouseEnter={() => onChangeAlbumShader?.(alb.shaderIndex)}
                onClick={() => {
                  onChangeAlbumShader?.(alb.shaderIndex);
                  onPlayAlbum(alb);
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', color: '#DCB4E8', marginBottom: 4 }}>
                  0{i + 1}
                </div>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {alb.title}
                </div>
                <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.62)', marginTop: 2 }}>
                  {alb.tracks.length} tracks
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Trending Album / Song Covers Peeking Up */}
        {trendingTracks.length > 0 && (
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#DCB4E8',
                marginBottom: 10,
              }}
            >
              Trending Nowadays
            </div>
            <div className="no-scrollbar" style={{ gap: 12, marginBottom: 0 }}>
              {trendingTracks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onPlayTrendingTrack?.(t, trendingTracks)}
                  style={{
                    flexShrink: 0,
                    width: 136,
                    padding: 10,
                    borderRadius: 16,
                    background: 'rgba(10, 11, 20, 0.62)',
                    border: '1px solid rgba(220, 180, 232, 0.18)',
                    color: '#f5f3f8',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <LandingCover src={t.coverXl || t.cover} alt={t.title} />
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {t.title}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'rgba(255,255,255,0.62)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {t.artist}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3 Feature Cards: Made for you, Live rooms, Sound your way */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                style={{
                  padding: '20px 18px',
                  borderRadius: 20,
                  background: 'rgba(12, 13, 24, 0.64)',
                  border: '1px solid rgba(220, 180, 232, 0.18)',
                  backdropFilter: 'blur(16px)',
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 11,
                    background: 'linear-gradient(135deg, rgba(220,180,232,0.22), rgba(147,197,253,0.18))',
                    display: 'grid',
                    placeItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <Icon size={18} color="#DCB4E8" />
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{f.title}</div>
                <div style={{ fontSize: 13, color: '#a9a6b8', lineHeight: 1.5 }}>{f.desc}</div>
              </div>
            );
          })}
        </div>
        {/* Native Android & iOS Download Section */}
        <div id="native-downloads" style={{ marginTop: 8 }}>
          <NativeDownloadsView compact onOpenFullDownloads={onOpenDownloads} />
        </div>
      </div>
    </div>
  );
}
