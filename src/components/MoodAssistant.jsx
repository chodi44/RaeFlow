import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Play, Mic, MicOff, Send } from 'lucide-react';

const MOODS = [
  { id: 'happy', label: 'Happy', emoji: '😊', query: 'feel good pop hits', gradient: 'linear-gradient(135deg, #f59e0b, #ec4899)' },
  { id: 'sad', label: 'Sad', emoji: '💔', query: 'sad acoustic emotional', gradient: 'linear-gradient(135deg, #6366f1, #9333ea)' },
  { id: 'relaxed', label: 'Relaxed', emoji: '😌', query: 'chill lo-fi ambient', gradient: 'linear-gradient(135deg, #06b6d4, #6366f1)' },
  { id: 'energetic', label: 'Energetic', emoji: '⚡', query: 'dance edm party hits', gradient: 'linear-gradient(135deg, #f97316, #ef4444)' },
  { id: 'romantic', label: 'Romantic', emoji: '💖', query: 'romantic love songs', gradient: 'linear-gradient(135deg, #ec4899, #f43f5e)' },
  { id: 'focus', label: 'Focus', emoji: '🎧', query: 'deep focus instrumental', gradient: 'linear-gradient(135deg, #8b5cf6, #3b82f6)' },
  { id: 'motivated', label: 'Motivated', emoji: '🔥', query: 'workout hip hop motivation', gradient: 'linear-gradient(135deg, #ef4444, #f59e0b)' },
  { id: 'sleep', label: 'Sleep', emoji: '🌙', query: 'sleep calm piano ambient', gradient: 'linear-gradient(135deg, #1e1b4b, #4c1d95)' },
];

function inferSearchFromText(text) {
  const lower = text.toLowerCase();
  if (/telugu/.test(lower)) return { query: `${text} telugu`, reply: 'Spinning up the best Telugu tracks for your vibe!' };
  if (/hindi|bollywood/.test(lower)) return { query: `${text} hindi`, reply: 'Queueing up fresh Hindi & Bollywood hits for you!' };
  if (/punjabi/.test(lower)) return { query: `${text} punjabi`, reply: 'Dropping high-energy Punjabi bangers!' };
  if (/tamil/.test(lower)) return { query: `${text} tamil`, reply: 'Curating trending Tamil tracks for you!' };
  if (/sleep|tired|bed|night|calm/.test(lower)) return { query: 'sleep calm ambient piano', reply: 'Curating soft, soothing ambient & piano tracks to help you unwind.' };
  if (/gym|workout|run|pump|energy|hype/.test(lower)) return { query: 'workout hip hop energetic', reply: 'Locking in high-BPM, high-energy tracks to power your session!' };
  if (/sad|cry|heart|miss|alone/.test(lower)) return { query: 'sad acoustic soul', reply: 'Here is a warm, heartfelt mix to match your mood.' };
  if (/love|romantic|date|crush/.test(lower)) return { query: 'romantic love hits', reply: 'Setting the mood with smooth romantic favorites.' };
  if (/study|work|code|focus|read/.test(lower)) return { query: 'lo-fi instrumental focus', reply: 'Dialing in distraction-free Lo-Fi and instrumental flow.' };
  if (/happy|party|celebrate|dance/.test(lower)) return { query: 'upbeat dance pop', reply: 'Turning up the vibe with upbeat feel-good anthems!' };
  return { query: text, reply: `Searching Mucify Hi-Fi for “${text}” and building your custom mix.` };
}

function speakAiDj(message) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(message);
    utter.rate = 1.02;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore if speech synthesis is blocked
  }
}

export default function MoodAssistant({ onPlayMoodTracks }) {
  const [selectedMood, setSelectedMood] = useState(MOODS[2]);
  const [promptText, setPromptText] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [aiDjVoice, setAiDjVoice] = useState(true);
  const [aiMessage, setAiMessage] = useState('Tell me how you feel in English, Hindi, Telugu, or any language—tap a mood or use your voice.');
  const [curatedTracks, setCuratedTracks] = useState([]);

  const runMoodQuery = async (query, replyText) => {
    setLoading(true);
    setAiMessage(replyText);
    if (aiDjVoice) speakAiDj(replyText);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      const tracks = (data.tracks || []).slice(0, 12);
      setCuratedTracks(tracks);
      if (tracks.length > 0) {
        onPlayMoodTracks(tracks);
      } else {
        setAiMessage('Could not find tracks for that mood right now—try another vibe!');
      }
    } catch {
      setAiMessage('Network error while curating tracks. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMood = (mood) => {
    setSelectedMood(mood);
    runMoodQuery(mood.query, `Curated a ${mood.label} Hi-Fi soundtrack for you.`);
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const text = promptText.trim();
    if (!text) return;
    const { query, reply } = inferSearchFromText(text);
    runMoodQuery(query, reply);
  };

  const handleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiMessage('Voice input is not supported in this browser—type your mood below instead.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListening(true);
    setAiMessage('Listening... tell me how you are feeling.');

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setPromptText(transcript);
      if (transcript) {
        const { query, reply } = inferSearchFromText(transcript);
        runMoodQuery(query, reply);
      }
    };
    rec.onerror = () => {
      setAiMessage('Could not hear voice clearly. Try typing your mood below.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      style={{ textAlign: 'center', padding: '14px 8px 36px', maxWidth: 840, margin: '0 auto' }}
    >
      <div className="ai-orb-ring">
        <Sparkles size={42} color="#fff" />
      </div>

      <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', margin: '0 0 8px', lineHeight: 1.15 }}>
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

      <div
        style={{
          margin: '12px auto 20px',
          padding: '10px 18px',
          borderRadius: 16,
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.14)',
          maxWidth: 560,
          fontSize: 13.5,
          color: 'rgba(255,255,255,0.85)',
        }}
      >
        {loading ? '✨ Curating your personalized Hi-Fi mix...' : aiMessage}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
        <button
          type="button"
          className={`filter-pill ${aiDjVoice ? 'active' : ''}`}
          style={{ padding: '5px 14px', fontSize: 12 }}
          onClick={() => setAiDjVoice((v) => !v)}
        >
          {aiDjVoice ? '🎙️ AI DJ Voice: ON' : '🎙️ AI DJ Voice: OFF'}
        </button>
      </div>

      {/* Text + Voice Input */}
      <form
        onSubmit={handleTextSubmit}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          maxWidth: 540,
          margin: '0 auto 24px',
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: 999,
          padding: '6px 8px 6px 16px',
        }}
      >
        <input
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          placeholder="Describe your mood (e.g. 'calm rain lo-fi' or 'gym hype')..."
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#fff',
            fontSize: 13.5,
          }}
        />
        <button
          type="button"
          className="glass-circle-btn"
          onClick={handleVoiceInput}
          title="Voice input"
          style={{
            width: 36,
            height: 36,
            background: listening ? 'var(--gradient-aura)' : undefined,
          }}
        >
          {listening ? <MicOff size={16} /> : <Mic size={16} />}
        </button>
        <button type="submit" className="ai-mode-btn" style={{ padding: '8px 14px' }}>
          <Send size={13} /> Ask AI
        </button>
      </form>

      {/* 8 Animated Mood Orbs */}
      <div className="mood-grid">
        {MOODS.map((mood) => {
          const isSelected = selectedMood.id === mood.id;
          return (
            <motion.button
              key={mood.id}
              whileHover={{ scale: 1.04, y: -3 }}
              whileTap={{ scale: 0.97 }}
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
              <div style={{ fontWeight: 700, fontSize: 14.5, color: '#fff' }}>{mood.label}</div>
            </motion.button>
          );
        })}
      </div>

      {/* Curated AI Results */}
      {curatedTracks.length > 0 && (
        <div style={{ marginTop: 28, textAlign: 'left' }}>
          <div className="section-header">
            <h3 className="section-title" style={{ fontSize: 17 }}>AI Curated For You</h3>
            <button
              className="btn-primary"
              style={{ padding: '7px 14px', fontSize: 12 }}
              onClick={() => onPlayMoodTracks(curatedTracks)}
            >
              <Play size={14} fill="#090812" /> Play Mix
            </button>
          </div>
          <div className="track-list">
            {curatedTracks.slice(0, 6).map((t, i) => (
              <div
                key={t.id}
                className="track-row"
                style={{ gridTemplateColumns: '44px 1fr auto' }}
                onClick={() => onPlayMoodTracks(curatedTracks.slice(i))}
              >
                <img src={t.cover} alt={t.title} />
                <div style={{ minWidth: 0 }}>
                  <div className="track-title">{t.title}</div>
                  <div className="track-artist">{t.artist}</div>
                </div>
                <span className="hifi-pill">{t.isFullTrack ? 'FULL' : '30s'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
