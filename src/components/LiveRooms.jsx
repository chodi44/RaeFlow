import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Plus,
  Send,
  ThumbsUp,
  Play,
  Volume2,
  Shield,
  Music,
  LogOut,
  Copy,
  MicOff,
  UserX,
  Sparkles,
  Maximize2,
  Minimize2,
  QrCode,
  X,
} from 'lucide-react';
import ConcertStage3D from './ConcertStage3D';

const WORLDS = [
  { id: 'concert', label: 'Concert' },
  { id: 'garden', label: 'Garden' },
  { id: 'alley', label: 'Neon Alley' },
  { id: 'lovers', label: "Lover's Sky" },
];

const ROOM_TEMPLATES = [
  { id: 'friends', label: 'Friends Room', world: 'garden', mood: 'Chill 🌿' },
  { id: 'lovers', label: "Lover's Room", world: 'lovers', mood: 'Romantic 💕' },
  { id: 'party', label: 'Concert Party', world: 'concert', mood: 'Hyped 🔥' },
];

const MOOD_EXPRESSIONS = ['Romantic 💕', 'Hyped 🔥', 'Chill 🌿', 'Emotional 💜', 'Dreamy ✨'];

const DANCES = [
  { id: 'jump', label: 'Jump' },
  { id: 'sway', label: 'Sway' },
  { id: 'spin', label: 'Spin' },
  { id: 'chill', label: 'Chill' },
];

const AVATARS = ['🎧', '🕺', '💃', '🦊', '⚡', '🌙', '🎤', '🦋'];
const REACTIONS = ['🔥', '💜', '🎶', '✨', '💃', '❤️'];

function getDanceAnimation(dance, active) {
  if (!active) return { y: 0, rotate: 0, scale: 1 };
  if (dance === 'jump') return { y: [0, -14, 0], scale: [1, 1.08, 1] };
  if (dance === 'sway') return { rotate: [-10, 10, -10], x: [-4, 4, -4] };
  if (dance === 'spin') return { rotate: [0, 360] };
  return { scale: [1, 1.05, 1] };
}

export default function LiveRooms({
  memberId,
  userName,
  currentTrack,
  onSyncRoomTrack,
  onSyncRoomPlayback,
  onRoomMembershipChange,
  audioBandsRef,
  initialRoomCode = '',
}) {
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomName, setRoomName] = useState('');
  const [joinCode, setJoinCode] = useState(() => initialRoomCode || '');
  const [guestName, setGuestName] = useState(() => userName || 'Guest');
  const [avatar, setAvatar] = useState('🎧');
  const [isPrivate, setIsPrivate] = useState(false);
  const [roomType, setRoomType] = useState('friends');
  const [world, setWorld] = useState('garden');
  const [fullscreen3D, setFullscreen3D] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [syncQuality, setSyncQuality] = useState('Excellent');
  const [tab, setTab] = useState('chat'); // 'chat' | 'requests' | 'guests' | 'studio'
  const [chatText, setChatText] = useState('');
  const [reqQuery, setReqQuery] = useState('');
  const [reqResults, setReqResults] = useState([]);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const lastSyncedStartRef = useRef(0);
  const lastSyncedPlayingRef = useRef(null);
  const lastRevisionRef = useRef(-1);

  const fetchLobby = async () => {
    try {
      const res = await fetch('/api/rooms');
      const data = await res.json();
      setRooms(data.rooms || []);
    } catch {}
  };

  useEffect(() => {
    if (typeof onRoomMembershipChange === 'function') {
      const me = activeRoom?.members?.find((m) => m.id === memberId);
      const isHostOrDj = Boolean(
        activeRoom && (activeRoom.adminId === memberId || activeRoom.musicianId === memberId || me?.role === 'host' || me?.role === 'dj')
      );
      onRoomMembershipChange(activeRoom?.id ? { roomId: activeRoom.id, isHostOrDj } : null);
    }
  }, [activeRoom?.id, activeRoom?.adminId, activeRoom?.musicianId, activeRoom?.members, memberId, onRoomMembershipChange]);

  useEffect(() => {
    if (activeRoom) return;
    fetchLobby();
    const id = setInterval(fetchLobby, 4000);
    return () => clearInterval(id);
  }, [activeRoom]);

  // Poll active room every 2 seconds for live stage, chat, reactions & playback sync
  useEffect(() => {
    if (!activeRoom?.id) return;
    const poll = async () => {
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/rooms/${activeRoom.id}?memberId=${encodeURIComponent(memberId)}`);
        if (res.status === 404) {
          setActiveRoom(null);
          setError('The host ended the room.');
          return;
        }
        const data = await res.json();
        const rtt = performance.now() - t0;
        setSyncQuality(rtt < 350 ? 'Excellent' : 'Good');
        if (data.room) {
          if (!data.room.members.some((m) => m.id === memberId)) {
            setActiveRoom(null);
            setError('You were removed from the room.');
            return;
          }
          setActiveRoom(data.room);
          const pb = data.room.playback;
          if (pb?.track) {
            const rev = pb.revision ?? 0;
            const isNewRevision = rev > lastRevisionRef.current;
            const stateChanged =
              isNewRevision ||
              pb.startedAt !== lastSyncedStartRef.current ||
              pb.isPlaying !== lastSyncedPlayingRef.current;
            if (stateChanged && rev >= lastRevisionRef.current) {
              lastRevisionRef.current = rev;
              lastSyncedStartRef.current = pb.startedAt;
              lastSyncedPlayingRef.current = pb.isPlaying;
              const serverNow = data.room.serverTime || Date.now();
              const offset = pb.isPlaying
                ? Math.max(0, (pb.positionSec || 0) + (serverNow - pb.startedAt) / 1000)
                : Math.max(0, pb.positionSec || 0);
              if (onSyncRoomPlayback) {
                onSyncRoomPlayback({ track: pb.track, isPlaying: pb.isPlaying, offsetSec: offset });
              } else if (pb.isPlaying) {
                onSyncRoomTrack?.(pb.track, offset);
              }
            }
          }
        }
      } catch {
        setSyncQuality('Reconnecting');
      }
    };
    const id = setInterval(poll, 2000);
    return () => clearInterval(id);
  }, [activeRoom?.id, memberId, onSyncRoomTrack, onSyncRoomPlayback]);

  const sendAction = async (type, payload = {}) => {
    if (!activeRoom?.id) return;
    try {
      const res = await fetch(`/api/rooms/${activeRoom.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, memberId, payload }),
      });
      const data = await res.json();
      if (data.ended) {
        setActiveRoom(null);
        return;
      }
      if (data.error) {
        setError(data.error);
        setTimeout(() => setError(''), 2500);
      } else if (data.room) {
        setActiveRoom(data.room);
      }
    } catch {}
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setError('');
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: roomName.trim(),
        memberId,
        memberName: userName,
        avatar,
        isPrivate,
        roomType,
        world,
      }),
    });
    const data = await res.json();
    if (data.room) {
      setActiveRoom(data.room);
      setRoomName('');
    }
  };

  const handleJoinRoom = async ({ roomId, code }) => {
    setError('');
    const res = await fetch('/api/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId,
        code,
        memberId,
        memberName: userName,
        avatar,
      }),
    });
    const data = await res.json();
    if (data.error) {
      setError(data.error);
    } else if (data.room) {
      setActiveRoom(data.room);
      setJoinCode('');
      if (data.room.playback?.track && data.room.playback.isPlaying) {
        const pb = data.room.playback;
        lastSyncedStartRef.current = pb.startedAt;
        const offset = Math.max(0, (pb.positionSec || 0) + (Date.now() - pb.startedAt) / 1000);
        onSyncRoomTrack(pb.track, offset);
      }
    }
  };

  const handleSearchRequests = async (e) => {
    e.preventDefault();
    if (!reqQuery.trim()) return;
    const res = await fetch(`/api/music/search?q=${encodeURIComponent(reqQuery.trim())}&fullOnly=1`);
    const data = await res.json();
    setReqResults((data.tracks || []).slice(0, 6));
  };

  if (!activeRoom) {
    return (
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div className="section-header" style={{ marginTop: 0 }}>
          <div>
            <h2 className="section-title">Live Rooms &amp; Lit Stage</h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.65)' }}>
              Listen together in sync, dance on stage, react with emojis, and vote on the next song.
            </p>
          </div>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: 13, marginBottom: 14 }}>
            {error}
          </div>
        )}

        {/* Avatar Picker */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <span style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.6)' }}>Your Stage Avatar:</span>
          {AVATARS.map((av) => (
            <button
              key={av}
              onClick={() => setAvatar(av)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                border: avatar === av ? '2px solid #DCB4E8' : '1px solid rgba(255,255,255,0.14)',
                background: avatar === av ? 'rgba(220,180,232,0.2)' : 'rgba(255,255,255,0.05)',
                fontSize: 18,
                cursor: 'pointer',
              }}
            >
              {av}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 24 }}>
          {/* Create Room */}
          <form
            onSubmit={handleCreateRoom}
            style={{
              padding: 18,
              borderRadius: 18,
              background: 'var(--glass-bg)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 15 }}>Create a Live 3D Room</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ROOM_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={`filter-pill ${roomType === tpl.id ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setRoomType(tpl.id);
                    setWorld(tpl.world);
                    if (tpl.id === 'lovers') setIsPrivate(true);
                  }}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {WORLDS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={`filter-pill ${world === w.id ? 'active' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={() => setWorld(w.id)}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <input
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Room name (e.g. Midnight Vibe)..."
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 10,
                padding: '9px 12px',
                color: '#fff',
                fontSize: 13.5,
                outline: 'none',
              }}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'rgba(255,255,255,0.72)', cursor: 'pointer' }}>
              <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              Private room (join by invite code only)
            </label>
            <button type="submit" className="btn-primary" style={{ justifyContent: 'center', background: '#DCB4E8', color: '#06070f' }}>
              <Plus size={16} /> Create Room
            </button>
          </form>

          {/* Join by Code */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleJoinRoom({ code: joinCode });
            }}
            style={{
              padding: 18,
              borderRadius: 18,
              background: 'var(--glass-bg)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 15 }}>Join with Invite Code</div>
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="6-char code (e.g. TW4829)"
              maxLength={8}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 10,
                padding: '9px 12px',
                color: '#fff',
                fontSize: 13.5,
                fontFamily: 'JetBrains Mono, monospace',
                outline: 'none',
              }}
            />
            <button type="submit" className="btn-secondary" style={{ justifyContent: 'center', marginTop: 'auto' }}>
              Join Room
            </button>
          </form>
        </div>

        {/* Active Public Rooms */}
        <h3 className="section-title" style={{ fontSize: 17, marginBottom: 12 }}>
          Active Public Rooms ({rooms.length})
        </h3>
        {rooms.length === 0 ? (
          <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13.5 }}>
            No public rooms live right now. Create one above and share the invite code!
          </div>
        ) : (
          <div className="track-list">
            {rooms.map((r) => (
              <div
                key={r.id}
                className="track-row"
                style={{ gridTemplateColumns: '1fr auto auto' }}
                onClick={() => handleJoinRoom({ roomId: r.id })}
              >
                <div>
                  <div className="track-title">{r.name}</div>
                  <div className="track-artist">
                    {r.currentTitle ? `Playing: ${r.currentTitle}` : 'Stage ready'} • {r.lighting} mode
                  </div>
                </div>
                <span className="hifi-pill">
                  <Users size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {r.memberCount}
                </span>
                <button className="btn-primary" style={{ padding: '6px 14px', fontSize: 12, background: '#DCB4E8', color: '#06070f' }}>
                  Join
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const isAdmin = activeRoom.adminId === memberId;
  const isMusician = activeRoom.musicianId === memberId || isAdmin;
  const me = activeRoom.members.find((m) => m.id === memberId);
  const stageTrack = activeRoom.playback?.track;
  const stagePlaying = Boolean(activeRoom.playback?.isPlaying);

  const stageBg =
    activeRoom.lighting === 'concert'
      ? 'radial-gradient(circle at 25% 15%, rgba(220,180,232,0.38), transparent 45%), radial-gradient(circle at 75% 15%, rgba(56,189,248,0.35), transparent 45%), rgba(8,10,20,0.82)'
      : activeRoom.lighting === 'club'
        ? 'radial-gradient(circle at 30% 20%, rgba(244,114,182,0.42), transparent 48%), radial-gradient(circle at 70% 20%, rgba(249,115,22,0.35), transparent 48%), rgba(12,6,18,0.85)'
        : 'radial-gradient(circle at 50% 30%, rgba(52,211,153,0.22), transparent 58%), rgba(8,12,18,0.82)';

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Room Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 className="section-title" style={{ margin: 0 }}>{activeRoom.name}</h2>
            <button
              className="hifi-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                navigator.clipboard?.writeText(activeRoom.code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1800);
              }}
              title="Copy invite code"
            >
              <Copy size={10} style={{ marginRight: 4 }} />
              {copiedCode ? 'COPIED' : `CODE: ${activeRoom.code}`}
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 3 }}>
            {activeRoom.members.length} on stage • {isAdmin ? 'You are Admin' : isMusician ? 'You are Musician' : 'Guest'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-primary"
            style={{ padding: '7px 14px', fontSize: 12, background: '#DCB4E8', color: '#06070f' }}
            onClick={() => setFullscreen3D(true)}
          >
            <Maximize2 size={14} /> Fullscreen 3D
          </button>
          <button
            className="btn-secondary"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={() => setShowQrModal(true)}
            title="QR & Invite Link"
          >
            <QrCode size={14} /> Invite
          </button>
          <span
            className="hifi-pill"
            style={{
              color: syncQuality === 'Excellent' ? '#6ee7b7' : syncQuality === 'Good' ? '#fcd34d' : '#fca5a5',
              borderColor: 'rgba(255,255,255,0.18)',
            }}
          >
            Sync: {syncQuality}
          </span>
          {isAdmin && (
            <button
              className="btn-secondary"
              style={{ borderColor: 'rgba(239,68,68,0.5)', color: '#fca5a5', padding: '7px 14px', fontSize: 12 }}
              onClick={() => sendAction('end_room')}
            >
              End Room
            </button>
          )}
          <button
            className="btn-secondary"
            style={{ padding: '7px 14px', fontSize: 12 }}
            onClick={() => setActiveRoom(null)}
          >
            <LogOut size={14} /> Leave
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '8px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {/* LIT STAGE */}
      <div
        style={{
          position: fullscreen3D ? 'fixed' : 'relative',
          inset: fullscreen3D ? 0 : undefined,
          zIndex: fullscreen3D ? 200 : 1,
          borderRadius: fullscreen3D ? 0 : 24,
          padding: fullscreen3D ? 18 : 22,
          minHeight: fullscreen3D ? '100dvh' : 240,
          background: stageBg,
          border: fullscreen3D ? 'none' : '1px solid rgba(220,180,232,0.28)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 14,
        }}
      >
        {/* Floating Emoji Reactions */}
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          <AnimatePresence>
            {activeRoom.reactions.map((rx) => (
              <motion.div
                key={rx.id}
                initial={{ y: 210, opacity: 1, scale: 0.7 }}
                animate={{ y: -20, opacity: 0, scale: 1.4 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.6, ease: 'easeOut' }}
                style={{
                  position: 'absolute',
                  left: `${rx.x}%`,
                  fontSize: 26,
                }}
              >
                {rx.emoji}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* DJ Booth / Now Playing on Stage */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, zIndex: 2 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#DCB4E8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              <Sparkles size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {stagePlaying ? 'Live on Stage' : 'Stage Idle'} • Mood: {activeRoom.mood || 'Hyped 🔥'}
            </div>
            <div style={{ fontWeight: 700, fontSize: 17, marginTop: 2 }}>
              {stageTrack ? `${stageTrack.title} — ${stageTrack.artist}` : 'Waiting for Musician to play a song'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {fullscreen3D && (
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => setFullscreen3D(false)}
              >
                <Minimize2 size={14} /> Exit Fullscreen
              </button>
            )}
            {stageTrack && (
              <button
                className="btn-secondary"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() => {
                  const pb = activeRoom.playback;
                  const offset = pb?.isPlaying
                    ? Math.max(0, (pb.positionSec || 0) + (Date.now() - pb.startedAt) / 1000)
                    : pb?.positionSec || 0;
                  onSyncRoomTrack(stageTrack, offset);
                }}
              >
                <Volume2 size={14} /> Turn Sound On / Sync
              </button>
            )}
            {isMusician && currentTrack && (
              <button
                className="btn-primary"
                style={{ padding: '7px 14px', fontSize: 12, background: '#DCB4E8', color: '#06070f' }}
                onClick={() => sendAction('play_track', { track: currentTrack, positionSec: 0 })}
              >
                <Play size={14} fill="#06070f" /> Play My Song to Room
              </button>
            )}
          </div>
        </div>

        {/* Real 3D Three.js Concert Arena / Garden / Alley / Lovers Sky */}
        <div style={{ position: 'relative', zIndex: 2, flex: fullscreen3D ? 1 : undefined }}>
          <ConcertStage3D
            members={activeRoom.members}
            musicianId={activeRoom.musicianId}
            lighting={activeRoom.lighting}
            world={activeRoom.world || 'concert'}
            isPlaying={stagePlaying}
            audioBandsRef={audioBandsRef}
            fullscreen={fullscreen3D}
          />
        </div>

        {/* Member Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, zIndex: 2 }}>
          {activeRoom.members.map((m) => (
            <span
              key={m.id}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.08)',
                border: m.id === activeRoom.musicianId ? '1px solid #DCB4E8' : '1px solid rgba(255,255,255,0.14)',
                fontSize: 11.5,
                fontWeight: 600,
              }}
            >
              {m.avatar} {m.name} {m.id === activeRoom.adminId ? '👑' : m.id === activeRoom.musicianId ? '🎵' : ''}
            </span>
          ))}
        </div>

        {/* Stage Controls: Dance Style + Mood Expression + Reactions + Admin Worlds & Lighting */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, zIndex: 2 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DANCES.map((d) => (
              <button
                key={d.id}
                className={`filter-pill ${me?.dance === d.id ? 'active' : ''}`}
                style={{ padding: '5px 11px', fontSize: 11.5 }}
                onClick={() => sendAction('set_dance', { dance: d.id })}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {MOOD_EXPRESSIONS.map((m) => (
              <button
                key={m}
                className={`filter-pill ${activeRoom.mood === m ? 'active' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => sendAction('set_mood', { mood: m })}
              >
                {m}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                onClick={() => sendAction('react', { emoji })}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  fontSize: 16,
                  cursor: 'pointer',
                }}
              >
                {emoji}
              </button>
            ))}
          </div>

          {isAdmin && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {WORLDS.map((w) => (
                <button
                  key={w.id}
                  className={`filter-pill ${activeRoom.world === w.id ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => sendAction('set_world', { world: w.id })}
                >
                  {w.label}
                </button>
              ))}
              {['concert', 'club', 'calm'].map((mode) => (
                <button
                  key={mode}
                  className={`filter-pill ${activeRoom.lighting === mode ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 11.5, textTransform: 'capitalize' }}
                  onClick={() => sendAction('set_lighting', { lighting: mode })}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Room Tabs: Chat | Requests & Voting | Listeners | Host Studio */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { id: 'chat', label: 'Live Chat' },
          { id: 'requests', label: `Queue & Requests (${activeRoom.requests.length})` },
          { id: 'guests', label: `Listeners (${activeRoom.members.length})` },
          ...(isAdmin ? [{ id: 'studio', label: 'Host Studio' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            className={`filter-pill ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'chat' && (
        <div style={{ padding: 16, borderRadius: 18, background: 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}>
          <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            {activeRoom.messages.map((msg) => (
              <div key={msg.id} style={{ fontSize: 13.5 }}>
                <span style={{ fontWeight: 700, color: '#DCB4E8', marginRight: 8 }}>{msg.sender}:</span>
                <span style={{ color: 'rgba(255,255,255,0.88)' }}>{msg.text}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              sendAction('chat', { text: chatText });
              setChatText('');
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Say something to the room..."
              style={{
                flex: 1,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 999,
                padding: '9px 14px',
                color: '#fff',
                fontSize: 13.5,
                outline: 'none',
              }}
            />
            <button type="submit" className="btn-primary" style={{ background: '#DCB4E8', color: '#06070f' }}>
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {tab === 'requests' && (
        <div style={{ padding: 16, borderRadius: 18, background: 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Queue Mode
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { id: 'democratic', label: 'Voting' },
                { id: 'host', label: 'Host' },
                { id: 'round_robin', label: 'Round Robin' },
                { id: 'ai_curated', label: 'AI Curated' },
              ].map((qm) => (
                <button
                  key={qm.id}
                  type="button"
                  className={`filter-pill ${(activeRoom.queueMode || 'democratic') === qm.id ? 'active' : ''}`}
                  style={{ padding: '5px 11px', fontSize: 11.5 }}
                  disabled={!isAdmin}
                  onClick={() => sendAction('set_queue_mode', { queueMode: qm.id })}
                >
                  {qm.label}
                </button>
              ))}
            </div>
          </div>
          <form onSubmit={handleSearchRequests} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              value={reqQuery}
              onChange={(e) => setReqQuery(e.target.value)}
              placeholder="Search any song to request..."
              style={{
                flex: 1,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 999,
                padding: '8px 14px',
                color: '#fff',
                fontSize: 13,
                outline: 'none',
              }}
            />
            <button type="submit" className="btn-secondary">Find</button>
          </form>

          {reqResults.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
              {reqResults.map((t) => (
                <div
                  key={t.id}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="track-title" style={{ fontSize: 13 }}>{t.title}</div>
                    <div className="track-artist" style={{ fontSize: 11.5 }}>{t.artist}</div>
                  </div>
                  <button
                    className="btn-primary"
                    style={{ padding: '5px 12px', fontSize: 12, background: '#DCB4E8', color: '#06070f' }}
                    onClick={() => {
                      sendAction('request_song', { track: t });
                      setReqResults([]);
                      setReqQuery('');
                    }}
                  >
                    Request
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeRoom.requests.length === 0 ? (
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>No song requests yet.</div>
            ) : (
              activeRoom.requests.map((r) => (
                <div
                  key={r.id}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="track-title" style={{ fontSize: 13.5 }}>{r.track.title}</div>
                    <div className="track-artist" style={{ fontSize: 11.5 }}>
                      {r.track.artist} • Requested by {r.requestedBy}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn-secondary"
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={() => sendAction('vote_request', { requestId: r.id })}
                    >
                      <ThumbsUp size={13} /> {r.votesCount}
                    </button>
                    {isMusician && (
                      <button
                        className="btn-primary"
                        style={{ padding: '5px 11px', fontSize: 12, background: '#DCB4E8', color: '#06070f' }}
                        onClick={() => sendAction('play_track', { track: r.track, positionSec: 0 })}
                      >
                        <Play size={12} fill="#06070f" /> Play
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'guests' && (
        <div style={{ padding: 16, borderRadius: 18, background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {activeRoom.members.map((m) => {
            const muted = activeRoom.mutedIds.includes(m.id);
            return (
              <div
                key={m.id}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  onClick={() => setSelectedMember(m)}
                >
                  <span style={{ fontSize: 20 }}>{m.avatar}</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.name}</div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>
                      {m.id === activeRoom.adminId ? 'Host' : m.id === activeRoom.musicianId ? 'DJ' : 'Listener'} •{' '}
                      <span style={{ color: m.status === 'Sound off' ? '#fca5a5' : m.status === 'Buffering' ? '#fcd34d' : '#6ee7b7' }}>
                        {m.status || 'Listening'}
                      </span>
                      {muted ? ' • Chat Muted' : ''}
                    </div>
                  </div>
                </div>
                {isAdmin && m.id !== memberId && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="icon-btn"
                      title="Make Musician"
                      onClick={() => sendAction('set_musician', { targetId: m.id })}
                    >
                      <Music size={15} color={activeRoom.musicianId === m.id ? '#DCB4E8' : undefined} />
                    </button>
                    <button
                      className="icon-btn"
                      title={muted ? 'Unmute' : 'Mute'}
                      onClick={() => sendAction('mute_member', { targetId: m.id })}
                    >
                      <MicOff size={15} color={muted ? '#fca5a5' : undefined} />
                    </button>
                    <button
                      className="icon-btn"
                      title="Remove from room"
                      onClick={() => sendAction('kick_member', { targetId: m.id })}
                    >
                      <UserX size={15} color="#fca5a5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'studio' && isAdmin && (
        <div style={{ padding: 16, borderRadius: 18, background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#dcb4e8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Host Studio Controls
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => sendAction('toggle_play')}>
              {activeRoom.playback?.isPlaying ? 'Pause for Everyone' : 'Play for Everyone'}
            </button>
            {activeRoom.requests.length > 0 && (
              <button type="button" className="btn-secondary" onClick={() => sendAction('next_request')}>
                Next in Queue
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={() => sendAction('seek_track', { positionSec: 0 })}>
              Restart Track
            </button>
            <button type="button" className="btn-secondary" onClick={() => sendAction('toggle_chat')}>
              Chat: {activeRoom.chatEnabled !== false ? 'Enabled' : 'Disabled'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => sendAction('toggle_lock')}>
              {activeRoom.locked ? 'Unlock Room' : 'Lock Room'}
            </button>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
            Move Your Avatar in 3D Studio
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { label: 'Center', x: 0, z: 0 },
              { label: 'DJ Desk', x: 0, z: -3 },
              { label: 'Left Speaker', x: -3.5, z: -1 },
              { label: 'Right Speaker', x: 3.5, z: -1 },
            ].map((pos) => (
              <button
                key={pos.label}
                type="button"
                className="filter-pill"
                style={{ padding: '5px 11px', fontSize: 11.5 }}
                onClick={() => sendAction('move_avatar', { x: pos.x, z: pos.z })}
              >
                {pos.label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
            Transfer Host or Assign Guest DJ
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {activeRoom.members
              .filter((m) => m.id !== memberId)
              .map((m) => (
                <div key={m.id} className="sheet-item" style={{ cursor: 'default' }}>
                  <span>{m.avatar} {m.name}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => sendAction('set_musician', { targetId: m.id })}
                    >
                      {activeRoom.musicianId === m.id ? 'DJ ✓' : 'Make DJ'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => sendAction('transfer_host', { targetId: m.id })}
                    >
                      Make Host
                    </button>
                  </div>
                </div>
              ))}
            {activeRoom.members.length <= 1 && (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Invite listeners with the QR code or room code to assign DJs or transfer host.
              </div>
            )}
          </div>
        </div>
      )}

      {selectedMember && (
        <div className="bottom-sheet-backdrop" onClick={() => setSelectedMember(null)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <div className="sheet-handle" />
            <div style={{ fontSize: 42, marginBottom: 8 }}>{selectedMember.avatar}</div>
            <h4 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800 }}>{selectedMember.name}</h4>
            <div style={{ fontSize: 13, color: '#dcb4e8', marginBottom: 14 }}>
              {selectedMember.id === activeRoom.adminId ? 'Host' : selectedMember.id === activeRoom.musicianId ? 'DJ' : 'Listener'} • {selectedMember.status || 'Listening'}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  sendAction('react', { emoji: '🔥' });
                  setSelectedMember(null);
                }}
              >
                Send Reaction 🔥
              </button>
              <button type="button" className="btn-secondary" onClick={() => setSelectedMember(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showQrModal && (
        <div className="bottom-sheet-backdrop" onClick={() => setShowQrModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <div className="sheet-handle" />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Invite Friends to Room</h4>
              <button type="button" className="icon-btn" onClick={() => setShowQrModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
              Room Code: <b style={{ color: '#dcb4e8', letterSpacing: '0.1em' }}>{activeRoom.code}</b>
            </div>
            <div style={{ display: 'inline-block', padding: 12, borderRadius: 16, background: '#fff', marginBottom: 14 }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`${window.location.origin}/?room=${activeRoom.code}`)}`}
                alt={`QR Code for room ${activeRoom.code}`}
                style={{ width: 160, height: 160, display: 'block' }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ minHeight: 44 }}
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/?room=${activeRoom.code}`);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1800);
                }}
              >
                <Copy size={15} /> {copiedCode ? 'Copied Link!' : 'Copy Invite Link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
