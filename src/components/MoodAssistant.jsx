import React, { useState } from 'react';
import { Sparkles, Play } from 'lucide-react';

const MOODS = [
  {
    id: 'chill',
    label: 'Relaxed',
    emoji: '😌',
    query: 'lo-fi chill',
    gradient: 'linear-gradient(135deg, #6366f1, #06b6d4)',
    desc: 'Warm ambient & smooth chill beats',
  },
  {
    id: 'energetic',
    label: 'Energetic',
    emoji: '⚡',
    query: 'dance pop hits',
    gradient: 'linear-gradient(135deg, #f97316, #ec4899)',
    desc: 'High-tempo anthems & club energy',
  },
  {
    id: 'focus',
    label: 'Deep Focus',
    emoji: '🎧',
    query: 'instrumental ambient',
    gradient: 'linear-gradient(135deg, #8b5cf6, #3b82f6)',
    desc: 'Pure flow & instrumental clarity',
  },
  {
    id: 'heartbreak',
    label: 'Emotional',
    emoji: '💔',
    query: 'acoustic soul ballad',
    gradient: 'linear-gradient(135deg, #ec4899, #9333ea)',
    desc: 'Soulful vocals & late-night feels',
  },
  {
    id: 'night',
    label: 'Late Night',
    emoji: '🌙',
    query: 'r&b midnight',
    gradient: 'linear-gradient(135deg, #312e81, #7c3aed)',
    desc: 'Silky R&B & nocturnal grooves',
  },
  {
    id: 'workout',
    label: 'Workout',
    emoji: '🔥',
    query: 'hip hop workout',
    gradient: 'linear-gradient(135deg, #ef4444, #f59e0b)',
    desc: 'Heavy bass & relentless momentum',
  },
];

export default function MoodAssistant({ onPlayMoodTracks }) {
  const [selectedMood, setSelectedMood] = useState(MOODS[0]);
  const [loading, setLoading] = useState(false);

  const handleSelectMood = async (mood) => {
    setSelectedMood(mood);
    setLoading(true);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(mood.query)}`);
      const data = await res.json();
      if (data.tracks && data.tracks.length > 0) {
        onPlayMoodTracks(data.tracks, mood);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ textAlign: 'center', padding: '18px 10px 36px' }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '7px 16px',
          borderRadius: 999,
          background: 'linear-gradient(135deg, rgba(249,115,22,0.28), rgba(168,85,247,0.28))',
          border: '1px solid rgba(255,255,255,0.18)',
          fontSize: 12.5,
          fontWeight: 600,
          marginBottom: 18,
        }}
      >
        <Sparkles size={14} color="#fbbf24" />
        AI Music Assistant
      </div>

      <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', margin: '0 0 10px', lineHeight: 1.15 }}>
        How are you really{' '}
        <span
          style={{
            fontStyle: 'italic',
            background: 'linear-gradient(135deg, #fb923c, #f472b6)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          feeling
        </span>{' '}
        today?
      </h1>
      <p style={{ color: 'rgba(255,255,255,0.62)', fontSize: 14.5, maxWidth: 460, margin: '0 auto 26px' }}>
        Pick your current mood and Mucify will instantly curate and play a Hi-Fi soundtrack tailored to your vibe.
      </p>

      <div className="mood-grid">
        {MOODS.map((mood) => {
          const isSelected = selectedMood.id === mood.id;
          return (
            <button
              key={mood.id}
              className="mood-orb-card"
              onClick={() => handleSelectMood(mood)}
              style={{
                borderColor: isSelected ? 'rgba(249, 115, 22, 0.7)' : undefined,
                background: isSelected ? 'rgba(255,255,255,0.12)' : undefined,
              }}
            >
              <div className="mood-orb" style={{ background: mood.gradient }}>
                {mood.emoji}
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>{mood.label}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.58)', lineHeight: 1.35 }}>{mood.desc}</div>
              <span
                style={{
                  marginTop: 4,
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#fb923c',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Play size={12} fill="#fb923c" /> {loading && isSelected ? 'Curating...' : 'Play Vibe'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
