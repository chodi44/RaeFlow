import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  Music,
  Heart,
  Home,
  Compass,
  Search,
  Plus,
  Trash2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Volume2,
  VolumeX,
  Sliders,
  Settings,
  Mic2,
  RefreshCw,
  ListMusic,
  Clock,
  Maximize2,
  Sparkles,
  ListPlus,
  Wand2,
  Upload,
  User,
  Copy,
  Share2,
  Edit3,
  ArrowUp,
  BarChart3,
  Download,
  Radio,
  ListOrdered,
} from 'lucide-react';
import { hifiEngine, EQ_PRESETS } from './audio/hifiEngine';
import { inspectLocalAudioFile } from './audio/headerParser';
import { authClient } from './auth/authClient';
import HiFiDrawer from './components/HiFiDrawer';
import LyricsDrawer from './components/LyricsDrawer';
import MoodAssistant from './components/MoodAssistant';
import QueuePanel, { AUTOPLAY_OPTIONS } from './components/QueuePanel';
import FullPlayer from './components/FullPlayer';
import AuthPage from './components/AuthPage';
import { App as CapApp } from '@capacitor/app';
import { TideBackground, SCENES, sceneFor } from './components/TideBackground';
import LandingPage from './components/LandingPage';
import LiveRooms from './components/LiveRooms';
import NativeDownloadsView from './components/NativeDownloadsView';
import UpdatePromptModal from './components/UpdatePromptModal';
import { TIDEWAVE_ALBUMS } from './data/tidewaveAlbums';
import { PHOTO_BACKGROUNDS, photoBgFor } from './data/photoBackgrounds';

const GENRES = [
  'Pop',
  'Hip-Hop',
  'Electronic',
  'Rock',
  'Lo-Fi',
  'R&B',
  'Jazz',
  'Bollywood',
  'K-Pop',
  'Classical',
];

const HOME_FILTERS = ['All', 'New Release', 'Trending', 'Full Hi-Fi'];

const DEFAULT_LISTS = [
  { id: 'list-hifi-chill', name: 'Hi-Fi Chill Vibes', tracks: [] },
  { id: 'list-workout', name: 'Workout Energy', tracks: [] },
];

const FALLBACK_COVER =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%25' stop-color='%238b5cf6'/><stop offset='50%25' stop-color='%23ec4899'/><stop offset='100%25' stop-color='%23f97316'/></linearGradient></defs><rect width='200' height='200' rx='24' fill='url(%23g)'/><circle cx='100' cy='100' r='36' fill='rgba(255,255,255,0.2)'/><path d='M108 72v42.5a13.5 13.5 0 1 1-6-11.2V80h20v10h-14z' fill='white'/></svg>";

function onImgError(e) {
  if (e.currentTarget.src !== FALLBACK_COVER) {
    e.currentTarget.src = FALLBACK_COVER;
  }
}

function resolveApiUrl(url) {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('/api/')) {
    const base = (typeof window !== 'undefined' && window.__RAEFLOW_API_BASE__) || '';
    return `${base}${url}`;
  }
  return url;
}

function TrackCover({ src, alt, size = 44, radius = 10, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const resolvedSrc = resolveApiUrl(src);
  if (!resolvedSrc || failed) {
    return (
      <div
        className={className}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: 'linear-gradient(135deg, rgba(220,180,232,0.3), rgba(56,189,248,0.22))',
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
        }}
      >
        <Music size={Math.max(16, Math.round(size * 0.42))} color="#f5f3f8" />
      </div>
    );
  }
  return (
    <img
      src={resolvedSrc}
      alt={alt || ''}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        objectFit: 'cover',
        flexShrink: 0,
        display: 'block',
      }}
    />
  );
}

function cleanTrackTitle(title, artist) {
  const raw = String(title || '').trim();
  if (!raw) return 'Untitled';
  if (!artist) return raw;
  const parts = raw.split(/\s+[-–]\s+/);
  if (parts.length >= 2) {
    const tail = parts[parts.length - 1].toLowerCase();
    const firstArtist = String(artist).split(',')[0].trim().toLowerCase();
    if (firstArtist && (tail.includes(firstArtist) || firstArtist.includes(tail))) {
      return parts.slice(0, -1).join(' - ').trim();
    }
  }
  return raw;
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function loadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Navigation & Views
  const [view, setView] = useState('home'); // 'home' | 'mood' | 'explore' | 'search' | 'liked' | 'recent' | 'library' | 'playlist'
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [homeFilter, setHomeFilter] = useState('All');
  const [fullOnly, setFullOnly] = useState(true);
  const fileInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const [userName, setUserName] = useState(() => loadStorage('mucify_username', 'Music Lover'));
  const [tasteLanguages, setTasteLanguages] = useState(() =>
    loadStorage('mucify_taste_langs', ['English', 'Hindi', 'Telugu'])
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [stats, setStats] = useState(() =>
    loadStorage('mucify_stats', { playsCount: 0, artistCounts: {}, songCounts: {} })
  );
  const [shareToast, setShareToast] = useState('');
  const [streamQuality, setStreamQuality] = useState(() => loadStorage('mucify_quality', 'high'));
  const [crossfadeSec, setCrossfadeSec] = useState(() => loadStorage('mucify_crossfade', 0));
  const [autoplayMode, setAutoplayMode] = useState(() => loadStorage('mucify_autoplay_mode', 'similar'));
  const [showDesktopQueue, setShowDesktopQueue] = useState(true);
  const [smartRecommendations, setSmartRecommendations] = useState([]);
  const skippedIdsRef = useRef([]);
  const activeRoomRef = useRef(null);
  const [masterTracks, setMasterTracks] = useState([]);
  const [autoContentUpdate, setAutoContentUpdate] = useState(() => loadStorage('raeflow_auto_content_update', true));
  const [contentManifest, setContentManifest] = useState(() => loadStorage('raeflow_content_manifest', { version: '1.0.0' }));
  const [pendingUpdateInfo, setPendingUpdateInfo] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [authSession, setAuthSession] = useState(() => {
    const cached = loadStorage('raeflow_device_auth', null);
    return cached?.user ? { user: cached.user } : null;
  });
  const initialRoomCode = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('room') || '';
    } catch {
      return '';
    }
  }, []);
  const [authScreen, setAuthScreen] = useState(() => (initialRoomCode ? 'guest-room' : 'landing')); // 'landing' | 'login' | 'signup' | 'taste' | 'guest-room'
  const [pickedArtists, setPickedArtists] = useState([]);
  const [showLanding, setShowLanding] = useState(() => !loadStorage('raeflow_device_auth', null));
  const [activeAlbumShader, setActiveAlbumShader] = useState(0);
  const [activeScene, setActiveScene] = useState('auto'); // 'auto' | SCENES[i].id
  const [visualizerOnly, setVisualizerOnly] = useState(false);
  const audioBandsRef = useRef({ bass: 0, mids: 0, highs: 0 });
  const [cloudSyncStatus, setCloudSyncStatus] = useState('');
  const resumeSeekRef = useRef(0);
  const [remotePlayback, setRemotePlayback] = useState(null);
  const cloudLoadedRef = useRef(false);
  const skipNextCloudSaveRef = useRef(false);
  const deviceIdRef = useRef(
    (() => {
      const existing = loadStorage('raeflow_device_id', null);
      if (existing) return existing;
      const id = `dev-${Math.random().toString(36).slice(2, 10)}`;
      try {
        localStorage.setItem('raeflow_device_id', JSON.stringify(id));
      } catch { }
      return id;
    })()
  );
  const preloadRef = useRef(null);

  // Music Data (Auto-updated)
  const [latestData, setLatestData] = useState({
    chartTracks: [],
    fullTracks: [],
    latestHits: [],
    updatedAt: null,
  });
  const [syncing, setSyncing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);

  // Explore & Search
  const [selectedGenre, setSelectedGenre] = useState('Pop');
  const [genreTracks, setGenreTracks] = useState([]);
  const [genreLoading, setGenreLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [deviceTracks, setDeviceTracks] = useState([]);
  const [customPlugins, setCustomPlugins] = useState(() => loadStorage('raeflow_plugins', []));
  const [pluginNameInput, setPluginNameInput] = useState('');
  const [pluginUrlInput, setPluginUrlInput] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('raeflow_plugins', JSON.stringify(customPlugins));
    } catch {}
  }, [customPlugins]);

  // Personal Library ("My List" & Followed Artists)
  const [likedTracks, setLikedTracks] = useState(() => loadStorage('mucify_liked', []));
  const [recentTracks, setRecentTracks] = useState(() => loadStorage('mucify_recent', []));
  const [downloadedTracks, setDownloadedTracks] = useState(() => loadStorage('raeflow_downloads', []));
  const [playlists, setPlaylists] = useState(() => loadStorage('mucify_playlists', DEFAULT_LISTS));
  const [followedArtists, setFollowedArtists] = useState(() => loadStorage('mucify_artists', []));
  const [newListName, setNewListName] = useState('');
  const [showNewListInput, setShowNewListInput] = useState(false);
  const [addMenuTrack, setAddMenuTrack] = useState(null);

  // Audio Player State (restored across refresh/reopen)
  const audioRef = useRef(null);
  const userInitiatedPlayRef = useRef(false);
  const stallTimerRef = useRef(null);
  const initialPlayback = useMemo(() => loadStorage('raeflow_playback_local', null), []);
  const [queue, setQueue] = useState(() => (Array.isArray(initialPlayback?.queue) ? initialPlayback.queue : []));
  const [queueIndex, setQueueIndex] = useState(() => {
    const idx = initialPlayback?.queueIndex;
    return typeof idx === 'number' && idx >= 0 ? idx : -1;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Number(initialPlayback?.currentTime) || 0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(() => Boolean(initialPlayback?.shuffle));
  const [repeatMode, setRepeatMode] = useState(() => initialPlayback?.repeatMode || 'off'); // 'off' | 'all' | 'one'

  useEffect(() => {
    if (initialPlayback?.currentTime > 0 && resumeSeekRef.current === 0) {
      resumeSeekRef.current = Number(initialPlayback.currentTime) || 0;
    }
  }, []);

  const currentTimeBucket = Math.floor(currentTime / 2);
  useEffect(() => {
    try {
      localStorage.setItem(
        'raeflow_playback_local',
        JSON.stringify({
          queue: queue.slice(0, 50),
          queueIndex,
          currentTime,
          isPlaying,
          shuffle,
          repeatMode,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [queue, queueIndex, currentTimeBucket, isPlaying, shuffle, repeatMode]);

  // Hi-Fi DSP & Drawers
  const [hifiEnabled, setHifiEnabled] = useState(true);
  const [activePreset, setActivePreset] = useState('Hi-Fi Studio');
  const [eqGains, setEqGains] = useState([...EQ_PRESETS['Hi-Fi Studio']]);
  const [showHiFiDrawer, setShowHiFiDrawer] = useState(false);
  const [showQualitySheet, setShowQualitySheet] = useState(false);
  const [newSheetPlaylistName, setNewSheetPlaylistName] = useState('');
  const [showLyricsDrawer, setShowLyricsDrawer] = useState(false);
  const [showQueueSheet, setShowQueueSheet] = useState(false);
  const [selectedArtist, setSelectedArtist] = useState({ name: '', cover: '', tracks: [], loading: false });
  const [immersiveMode, setImmersiveMode] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const downloadedIds = useMemo(() => new Set(downloadedTracks.map((t) => t.id)), [downloadedTracks]);
  const followedSet = useMemo(() => new Set(followedArtists), [followedArtists]);
  const isMobileBrowser = useMemo(
    () =>
      typeof window !== 'undefined' &&
      (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
        window.matchMedia?.('(pointer: coarse)')?.matches),
    []
  );

  // Extract unique trending artists from live data (full tracks when fullOnly is ON)
  const trendingArtists = useMemo(() => {
    const combined = fullOnly
      ? latestData.fullTracks
      : [...latestData.fullTracks, ...latestData.chartTracks, ...latestData.latestHits];
    const seen = new Set();
    const list = [];
    for (const t of combined) {
      const primaryName = (t.artist || '').split(',')[0].trim();
      if (!primaryName || seen.has(primaryName)) continue;
      seen.add(primaryName);
      list.push({
        name: primaryName,
        cover: t.coverXl || t.cover,
        source: t.source,
        sampleTrack: t,
      });
      if (list.length >= 6) break;
    }
    return list;
  }, [latestData]);

  // Filtered home tracks based on pill (100% full-length songs in All & Full Hi-Fi)
  const filteredDailyTracks = useMemo(() => {
    if (homeFilter === 'New Release') return fullOnly ? latestData.fullTracks : latestData.latestHits;
    if (homeFilter === 'Trending') return fullOnly ? latestData.fullTracks : latestData.chartTracks;
    if (homeFilter === 'Full Hi-Fi') return latestData.fullTracks;
    return latestData.fullTracks.slice(0, 14);
  }, [homeFilter, fullOnly, latestData]);

  // Persist Library
  useEffect(() => {
    localStorage.setItem('mucify_liked', JSON.stringify(likedTracks));
  }, [likedTracks]);
  useEffect(() => {
    localStorage.setItem('mucify_recent', JSON.stringify(recentTracks));
  }, [recentTracks]);
  useEffect(() => {
    localStorage.setItem('raeflow_downloads', JSON.stringify(downloadedTracks));
  }, [downloadedTracks]);
  useEffect(() => {
    localStorage.setItem('mucify_playlists', JSON.stringify(playlists));
  }, [playlists]);
  useEffect(() => {
    localStorage.setItem('mucify_artists', JSON.stringify(followedArtists));
  }, [followedArtists]);
  useEffect(() => {
    localStorage.setItem('mucify_username', JSON.stringify(userName));
  }, [userName]);
  useEffect(() => {
    localStorage.setItem('mucify_taste_langs', JSON.stringify(tasteLanguages));
  }, [tasteLanguages]);
  useEffect(() => {
    localStorage.setItem('mucify_stats', JSON.stringify(stats));
  }, [stats]);
  useEffect(() => {
    localStorage.setItem('mucify_quality', JSON.stringify(streamQuality));
  }, [streamQuality]);
  useEffect(() => {
    localStorage.setItem('mucify_crossfade', JSON.stringify(crossfadeSec));
  }, [crossfadeSec]);

  // Fetch verified Hi-Res masters if available
  useEffect(() => {
    fetch('/api/hifi/masters')
      .then((r) => r.json())
      .then((d) => setMasterTracks(d.masters || []))
      .catch(() => { });
  }, []);

  // Load Neon Auth session or 90-day persistent device token & sync cloud state
  const getActiveToken = useCallback(async () => {
    try {
      const { data: sessionData } = await authClient.getSession();
      if (sessionData?.user) {
        const { data: tokenData } = await authClient.token();
        if (tokenData?.token) {
          // Mint/refresh 90-day device token for reliable mobile persistence
          const dtRes = await fetch('/api/auth/device-token', {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokenData.token}` },
          });
          if (dtRes.ok) {
            const { deviceToken } = await dtRes.json();
            if (deviceToken) {
              localStorage.setItem(
                'raeflow_device_auth',
                JSON.stringify({ token: deviceToken, user: sessionData.user })
              );
              return { token: deviceToken, user: sessionData.user };
            }
          }
          return { token: tokenData.token, user: sessionData.user };
        }
      }
    } catch {
      // Fallback to cached device token below
    }
    const cached = loadStorage('raeflow_device_auth', null);
    if (cached?.token && cached?.user) return cached;
    return null;
  }, []);

  const loadCloudState = useCallback(async () => {
    try {
      const active = await getActiveToken();
      if (!active?.user || !active?.token) {
        setAuthSession(null);
        return;
      }
      setAuthSession({ user: active.user });
      const res = await fetch('/api/user/state', {
        headers: { Authorization: `Bearer ${active.token}` },
      });
      if (!res.ok) {
        cloudLoadedRef.current = true;
        return;
      }
      const { state } = await res.json();
      if (state) {
        if (state.display_name) setUserName(state.display_name);
        else if (active.user.name) setUserName(active.user.name);
        else if (active.user.email) setUserName(active.user.email.split('@')[0]);

        if (Array.isArray(state.taste_languages)) setTasteLanguages(state.taste_languages);
        if (Array.isArray(state.liked_tracks)) setLikedTracks(state.liked_tracks);
        if (Array.isArray(state.recent_tracks)) setRecentTracks(state.recent_tracks);
        if (Array.isArray(state.downloaded_tracks)) setDownloadedTracks(state.downloaded_tracks);
        if (Array.isArray(state.playlists) && state.playlists.length > 0) setPlaylists(state.playlists);
        if (Array.isArray(state.followed_artists)) setFollowedArtists(state.followed_artists);
        if (state.stats) setStats(state.stats);
        if (state.playback_state?.currentTrack && state.playback_state?.deviceId !== deviceIdRef.current) {
          setRemotePlayback(state.playback_state);
        }
        setCloudSyncStatus('Synced');
      } else {
        const fallbackName = active.user.name || (active.user.email ? active.user.email.split('@')[0] : 'Music Lover');
        setUserName(fallbackName);
      }
      cloudLoadedRef.current = true;
    } catch {
      cloudLoadedRef.current = true;
    }
  }, [getActiveToken]);

  useEffect(() => {
    loadCloudState();
  }, [loadCloudState]);

  // Auto-save state to Neon Postgres when signed in (only AFTER cloud state loaded so we never overwrite!)
  useEffect(() => {
    if (!authSession?.user || !cloudLoadedRef.current) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const active = await getActiveToken();
        if (!active?.token) return;
        setCloudSyncStatus('Saving...');
        const res = await fetch('/api/user/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${active.token}`,
          },
          body: JSON.stringify({
            email: authSession.user.email,
            displayName: userName,
            tasteLanguages,
            likedTracks,
            recentTracks,
            downloadedTracks,
            playlists,
            followedArtists,
            stats,
          }),
        });
        if (res.ok) setCloudSyncStatus('Synced');
      } catch {
        setCloudSyncStatus('Offline');
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    authSession?.user?.id,
    getActiveToken,
    userName,
    tasteLanguages,
    likedTracks,
    recentTracks,
    downloadedTracks,
    playlists,
    followedArtists,
    stats,
  ]);

  const handleSignOut = async () => {
    localStorage.removeItem('raeflow_device_auth');
    await authClient.signOut().catch(() => { });
    cloudLoadedRef.current = false;
    setAuthSession(null);
    setAuthScreen('landing');
    setRemotePlayback(null);
    setCloudSyncStatus('');
  };

  const openArtistProfile = useCallback(async (artistName, cover = '') => {
    const clean = String(artistName || '').split(',')[0].trim();
    if (!clean) return;
    setSelectedArtist({ name: clean, cover, tracks: [], loading: true });
    setView('artist');
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(clean)}&fullOnly=1`);
      const data = await res.json();
      const tracks = (data.tracks || []).filter((t) => t.isFullTrack !== false);
      setSelectedArtist({
        name: clean,
        cover: cover || tracks[0]?.coverXl || tracks[0]?.cover || '',
        tracks,
        loading: false,
      });
    } catch {
      setSelectedArtist((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  const saveQueueAsPlaylist = () => {
    if (!queue.length) return;
    const pl = {
      id: `pl-${Date.now()}`,
      name: `Queue Mix (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      tracks: [...queue],
    };
    setPlaylists((prev) => [pl, ...prev]);
    setActivePlaylistId(pl.id);
    setView('playlist');
    setShowQueueSheet(false);
  };

  const clearQueue = () => {
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
  };
  useEffect(() => {
    if (!authSession?.user || !currentTrack) return;
    const timer = setTimeout(async () => {
      try {
        const active = await getActiveToken();
        if (!active?.token) return;
        await fetch('/api/user/playback', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${active.token}`,
          },
          body: JSON.stringify({
            playback: {
              currentTrack,
              currentTime,
              isPlaying,
              queue: queue.slice(0, 25),
              queueIndex,
              deviceId: deviceIdRef.current,
              deviceLabel: isMobileBrowser ? 'Mobile' : 'Desktop',
              updatedAt: Date.now(),
            },
          }),
        });
      } catch { }
    }, 800);
    return () => clearTimeout(timer);
  }, [authSession?.user?.id, currentTrack?.id, isPlaying, Math.floor(currentTime / 10)]);

  // Poll for account state & playback from your other devices every 6 seconds when signed in
  useEffect(() => {
    if (!authSession?.user) return;
    const id = setInterval(async () => {
      try {
        const active = await getActiveToken();
        if (!active?.token) return;
        const res = await fetch('/api/user/state', {
          headers: { Authorization: `Bearer ${active.token}` },
        });
        if (!res.ok) return;
        const { state } = await res.json();
        if (!state) return;

        const pb = state.playback_state;
        if (pb?.currentTrack && pb.deviceId !== deviceIdRef.current) {
          setRemotePlayback(pb);
        }
        if (state.display_name && state.display_name !== userName) {
          skipNextCloudSaveRef.current = true;
          setUserName(state.display_name);
        }
        if (Array.isArray(state.liked_tracks) && JSON.stringify(state.liked_tracks.map((t) => t.id)) !== JSON.stringify(likedTracks.map((t) => t.id))) {
          skipNextCloudSaveRef.current = true;
          setLikedTracks(state.liked_tracks);
        }
        if (Array.isArray(state.playlists) && JSON.stringify(state.playlists) !== JSON.stringify(playlists)) {
          skipNextCloudSaveRef.current = true;
          setPlaylists(state.playlists);
        }
        if (Array.isArray(state.followed_artists) && JSON.stringify(state.followed_artists) !== JSON.stringify(followedArtists)) {
          skipNextCloudSaveRef.current = true;
          setFollowedArtists(state.followed_artists);
        }
        if (Array.isArray(state.recent_tracks) && JSON.stringify(state.recent_tracks.map((t) => t.id)) !== JSON.stringify(recentTracks.map((t) => t.id))) {
          skipNextCloudSaveRef.current = true;
          setRecentTracks(state.recent_tracks);
        }
        setCloudSyncStatus('Synced');
      } catch { }
    }, 6000);
    return () => clearInterval(id);
  }, [authSession?.user?.id, getActiveToken, userName, likedTracks, playlists, followedArtists, recentTracks]);

  const handleContinueRemotePlayback = () => {
    if (!remotePlayback?.currentTrack) return;
    userInitiatedPlayRef.current = true;
    resumeSeekRef.current = Number(remotePlayback.currentTime) || 0;
    const targetQueue = Array.isArray(remotePlayback.queue) && remotePlayback.queue.length
      ? remotePlayback.queue
      : [remotePlayback.currentTrack];
    setQueue(targetQueue);
    setQueueIndex(Math.max(0, remotePlayback.queueIndex || 0));
    setRemotePlayback(null);
  };

  // Capture PWA Install Prompt (Chrome / Android / Edge)
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  // Preload next track in queue for gapless / crossfade transitions
  useEffect(() => {
    const nextTrack = queueIndex >= 0 && queueIndex + 1 < queue.length ? queue[queueIndex + 1] : null;
    if (!nextTrack || !preloadRef.current) return;
    const url = nextTrack.previewUrl.startsWith('blob:')
      ? nextTrack.previewUrl
      : resolveApiUrl(
          nextTrack.previewUrl.startsWith('/api/')
            ? nextTrack.previewUrl
            : `/api/music/stream-proxy?url=${encodeURIComponent(nextTrack.previewUrl)}`
        );
    preloadRef.current.src = url;
  }, [queue, queueIndex]);

  // Restore last playing track & timestamp when user reopens RaeFlow
  useEffect(() => {
    const saved = loadStorage('mucify_resume', null);
    if (saved?.track?.previewUrl && queue.length === 0) {
      resumeSeekRef.current = saved.time || 0;
      setQueue([saved.track]);
      setQueueIndex(0);
    }
  }, []);

  // Persist resume position
  useEffect(() => {
    if (!currentTrack) return;
    localStorage.setItem('mucify_resume', JSON.stringify({ track: currentTrack, time: currentTime }));
  }, [currentTrack?.id, Math.floor(currentTime / 5)]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMinutesLeft <= 0) return;
    const id = setInterval(() => {
      setSleepMinutesLeft((m) => {
        if (m <= 1) {
          audioRef.current?.pause();
          setIsPlaying(false);
          return 0;
        }
        return m - 1;
      });
    }, 60000);
    return () => clearInterval(id);
  }, [sleepMinutesLeft]);

  // Sync playback speed
  useEffect(() => {
    const nm =
      typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android'
        ? window.Capacitor?.Plugins?.NativeMediaPlayer
        : null;
    if (nm && currentTrack && !currentTrack.previewUrl?.startsWith('blob:')) {
      nm.setPlaybackSpeed({ speed: playbackRate }).catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, currentTrack?.id]);

  // Fetch Latest Music (auto-refresh every 60s)
  const fetchLatest = useCallback(async (force = false) => {
    setSyncing(true);
    try {
      const res = await fetch(`/api/music/latest${force ? '?refresh=1' : ''}`);
      const data = await res.json();
      setLatestData({
        chartTracks: data.chartTracks || [],
        fullTracks: data.fullTracks || [],
        latestHits: data.latestHits || [],
        updatedAt: data.updatedAt || new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to sync latest music:', err);
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchLatest(false);
  }, [fetchLatest]);

  useEffect(() => {
    if (!autoSync) return;
    const id = setInterval(() => {
      fetchLatest(true);
    }, 60000);
    return () => clearInterval(id);
  }, [autoSync, fetchLatest]);

  // Fetch Genre Tracks
  useEffect(() => {
    if (view !== 'explore') return;
    let cancelled = false;
    setGenreLoading(true);
    fetch(`/api/music/genre?tag=${encodeURIComponent(selectedGenre)}&fullOnly=${fullOnly ? '1' : '0'}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setGenreTracks(d.tracks || []);
      })
      .catch(() => {
        if (!cancelled) setGenreTracks([]);
      })
      .finally(() => {
        if (!cancelled) setGenreLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, selectedGenre, fullOnly]);

  // Debounced Search with AbortController (prevents stale out-of-order results)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    setSearchLoading(true);
    const effectiveQuality =
      streamQuality === 'auto'
        ? navigator.connection?.effectiveType === '2g' || navigator.connection?.effectiveType === 'slow-2g'
          ? 'data_saver'
          : 'high'
        : streamQuality === 'data_saver'
          ? 'data_saver'
          : 'high';
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(q)}&fullOnly=${fullOnly ? '1' : '0'}&quality=${effectiveQuality}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        let merged = (data.tracks || []).filter((t) => t.isFullTrack !== false);
        const enabledPlugins = customPlugins.filter((p) => p.enabled && p.url);
        if (enabledPlugins.length) {
          const pluginLists = await Promise.all(
            enabledPlugins.map(async (pl) => {
              try {
                const targetUrl = pl.url.includes('{query}')
                  ? pl.url.replace('{query}', encodeURIComponent(q))
                  : `${pl.url}${pl.url.includes('?') ? '&' : '?'}q=${encodeURIComponent(q)}`;
                const pr = await fetch(targetUrl, { signal: controller.signal });
                const pd = await pr.json();
                const arr = Array.isArray(pd) ? pd : pd.tracks || pd.results || pd.data || [];
                return arr
                  .filter((t) => t && (t.previewUrl || t.url || t.streamUrl))
                  .map((t, i) => ({
                    id: t.id || `pl-${pl.id}-${i}`,
                    title: t.title || t.name || 'Untitled',
                    artist: t.artist || pl.name || 'Plugin',
                    album: t.album || pl.name || 'Custom Plugin',
                    cover: t.cover || t.artwork || FALLBACK_COVER,
                    coverXl: t.coverXl || t.cover || t.artwork || FALLBACK_COVER,
                    previewUrl: t.previewUrl || t.url || t.streamUrl,
                    isFullTrack: true,
                    source: pl.name || 'Plugin',
                  }));
              } catch {
                return [];
              }
            })
          );
          merged = [...merged, ...pluginLists.flat()];
        }
        setSearchResults(merged);
      } catch (err) {
        if (err.name !== 'AbortError') setSearchResults([]);
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, fullOnly]);

  const fetchRelatedTracks = useCallback(
    async (track, existingList = [], queryHint = '', modeOverride = null) => {
      if (!track || track.id?.startsWith('local-')) return [];
      const activeMode = modeOverride || autoplayMode;
      if (activeMode === 'stop' || activeMode === 'search_only') return [];
      try {
        const res = await fetch('/api/music/recommend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            track,
            mode: activeMode,
            queryHint: queryHint.trim(),
            likedIds: Array.from(likedIds),
            likedArtists: likedTracks.map((t) => String(t.artist || '').split(',')[0].trim()).filter(Boolean).slice(0, 8),
            skippedIds: skippedIdsRef.current.slice(-30),
            recentIds: recentTracks.map((t) => t.id).slice(0, 25),
            limit: 14,
            quality: streamQuality === 'data_saver' ? 'data_saver' : 'high',
          }),
        });
        const data = await res.json();
        const seen = new Set(existingList.map((t) => t.id));
        seen.add(track.id);
        return (data.tracks || []).filter((t) => t?.previewUrl && !seen.has(t.id));
      } catch {
        return [];
      }
    },
    [autoplayMode, likedIds, likedTracks, recentTracks, streamQuality]
  );

  useEffect(() => {
    localStorage.setItem('mucify_autoplay_mode', JSON.stringify(autoplayMode));
  }, [autoplayMode]);

  const broadcastRoomAction = useCallback((action, payload = {}) => {
    const room = activeRoomRef.current;
    if (!room?.roomId || !room?.isHostOrDj) return;
    fetch(`/api/rooms/${room.roomId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId: deviceIdRef.current, action, payload }),
    }).catch(() => {});
  }, []);

  // Audio playback setup
  const playTrackFromList = async (track, list, { fromRoomSync = false } = {}) => {
    userInitiatedPlayRef.current = true;
    const targetList = list && list.length ? [...list] : [track];
    const idx = targetList.findIndex((t) => t.id === track.id);
    setQueue(targetList);
    setQueueIndex(idx >= 0 ? idx : 0);

    if (!fromRoomSync) {
      broadcastRoomAction('play_track', { track, positionSec: 0 });
    }

    // Auto-append related songs (matching search query, mood, genre, artist, or taste)
    if (!track.id?.startsWith('local-')) {
      const hint = view === 'search' && searchQuery.trim() ? searchQuery.trim() : '';
      fetchRelatedTracks(track, targetList, hint).then((related) => {
        if (!related.length) return;
        setSmartRecommendations(related);
        if (autoplayMode !== 'stop' && autoplayMode !== 'search_only' && targetList.length < 10) {
          setQueue((prev) => {
            const ids = new Set(prev.map((p) => p.id));
            const additions = related.filter((r) => !ids.has(r.id));
            return additions.length ? [...prev, ...additions] : prev;
          });
        }
      });
    }

    setRecentTracks((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      return [track, ...filtered].slice(0, 40);
    });

    setStats((prev) => ({
      playsCount: (prev.playsCount || 0) + 1,
      artistCounts: {
        ...prev.artistCounts,
        [track.artist]: (prev.artistCounts?.[track.artist] || 0) + 1,
      },
      songCounts: {
        ...prev.songCounts,
        [track.title]: (prev.songCounts?.[track.title] || 0) + 1,
      },
    }));
  };

  // Keep native audio.loop synced for reliable lock-screen Repeat One
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.loop = repeatMode === 'one';
    }
  }, [repeatMode]);

  const nativeMedia =
    typeof window !== 'undefined' &&
    window.Capacitor?.getPlatform?.() === 'android' &&
    window.Capacitor?.Plugins?.NativeMediaPlayer
      ? window.Capacitor.Plugins.NativeMediaPlayer
      : null;

  const usingNativeExoPlayer = Boolean(nativeMedia && currentTrack && !currentTrack.previewUrl?.startsWith('blob:'));

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (!currentTrack?.previewUrl) {
      setIsPlaying(false);
      return;
    }
    const srcUrl = currentTrack.previewUrl.startsWith('blob:')
      ? currentTrack.previewUrl
      : resolveApiUrl(
          currentTrack.previewUrl.startsWith('/api/')
            ? currentTrack.previewUrl
            : `/api/music/stream-proxy?url=${encodeURIComponent(currentTrack.previewUrl)}`
        );

    // On Android APK, drive Media3 ExoPlayer + MediaSessionService as single source of truth
    if (nativeMedia && !currentTrack.previewUrl.startsWith('blob:')) {
      audio.pause();
      const seekSec = resumeSeekRef.current || 0;
      resumeSeekRef.current = 0;
      nativeMedia
        .playTrack({
          url: srcUrl,
          title: cleanTrackTitle(currentTrack.title, currentTrack.artist),
          artist: currentTrack.artist || 'RaeFlow',
          album: currentTrack.album || 'RaeFlow',
          cover: resolveApiUrl(currentTrack.coverXl || currentTrack.cover || ''),
          seekSec,
          autoPlay: Boolean(userInitiatedPlayRef.current),
        })
        .then(() => {
          if (userInitiatedPlayRef.current) setIsPlaying(true);
        })
        .catch(() => setIsPlaying(false));
      return;
    }

    // On mobile web, keep native <audio> pipeline unhooked from AudioContext so the OS
    // does NOT suspend audio when the phone screen turns off!
    if (!isMobileBrowser) {
      hifiEngine.init(audio);
      hifiEngine.resume();
    }

    if (audio.src !== new URL(srcUrl, window.location.href).href) {
      audio.src = srcUrl;
    }
    const targetVol = muted ? 0 : volume;
    audio.volume = crossfadeSec > 0 && !muted ? Math.min(0.15, targetVol) : targetVol;
    audio.playbackRate = playbackRate;
    if (userInitiatedPlayRef.current) {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          if (crossfadeSec > 0 && !muted && audioRef.current) {
            const steps = 10;
            const stepMs = Math.min(1800, crossfadeSec * 400) / steps;
            let step = 0;
            const fadeTimer = setInterval(() => {
              step += 1;
              if (!audioRef.current || step >= steps) {
                if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
                clearInterval(fadeTimer);
                return;
              }
              audioRef.current.volume = ((muted ? 0 : volume) * step) / steps;
            }, stepMs);
          }
        })
        .catch(() => setIsPlaying(false));
    }
  }, [currentTrack?.id, isMobileBrowser]);

  // Continuous playback: auto-refill queue when nearing the end
  useEffect(() => {
    if (!currentTrack || currentTrack.id?.startsWith('local-')) return;
    if (autoplayMode === 'stop' || autoplayMode === 'search_only') return;
    const remaining = queue.length - 1 - queueIndex;
    if (remaining <= 2) {
      const hint = view === 'search' && searchQuery.trim() ? searchQuery.trim() : '';
      fetchRelatedTracks(currentTrack, queue, hint).then((related) => {
        if (!related.length) return;
        setSmartRecommendations(related);
        setQueue((prev) => {
          const ids = new Set(prev.map((p) => p.id));
          const additions = related.filter((r) => !ids.has(r.id));
          return additions.length ? [...prev, ...additions] : prev;
        });
      });
    }
  }, [queueIndex, queue.length, currentTrack?.id, autoplayMode]);

  useEffect(() => {
    if (usingNativeExoPlayer) {
      nativeMedia.setVolume({ volume: muted ? 0 : volume }).catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted, usingNativeExoPlayer]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!currentTrack) return;
    userInitiatedPlayRef.current = true;
    if (usingNativeExoPlayer) {
      if (isPlaying) {
        await nativeMedia.pause().catch(() => {});
        setIsPlaying(false);
        broadcastRoomAction('pause', { positionSec: currentTime });
      } else {
        await nativeMedia.play().catch(() => {});
        setIsPlaying(true);
        broadcastRoomAction('play', { positionSec: currentTime });
      }
      return;
    }
    if (!audio) return;
    if (!isMobileBrowser) {
      hifiEngine.init(audio);
      await hifiEngine.resume();
    }
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      broadcastRoomAction('pause', { positionSec: audio.currentTime || 0 });
    } else {
      await audio.play();
      setIsPlaying(true);
      broadcastRoomAction('play', { positionSec: audio.currentTime || 0 });
    }
  };

  const handleNext = useCallback(async (isAutoEnd = false) => {
    if (!queue.length) return;
    userInitiatedPlayRef.current = true;

    // Track early manual skips to refine future recommendations
    if (!isAutoEnd && currentTrack?.id && audioRef.current && duration > 20 && audioRef.current.currentTime < duration * 0.3) {
      skippedIdsRef.current = [...skippedIdsRef.current.filter((id) => id !== currentTrack.id), currentTrack.id].slice(-40);
    }

    if (repeatMode === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => { });
      return;
    }
    let nextIdx = -1;
    if (shuffle && queue.length > 1) {
      const currentArtist = queue[queueIndex]?.artist;
      const otherArtistIndices = queue
        .map((item, idx) => (idx !== queueIndex && item?.artist !== currentArtist ? idx : -1))
        .filter((idx) => idx !== -1);
      const pool = otherArtistIndices.length
        ? otherArtistIndices
        : queue.map((_, idx) => idx).filter((idx) => idx !== queueIndex);
      nextIdx = pool[Math.floor(Math.random() * pool.length)];
    } else if (queueIndex + 1 < queue.length) {
      nextIdx = queueIndex + 1;
    } else if (autoplayMode === 'stop') {
      setIsPlaying(false);
      return;
    } else if (autoplayMode === 'search_only' && repeatMode !== 'all') {
      setIsPlaying(false);
      return;
    } else if (repeatMode === 'all' && queue.length > 0) {
      nextIdx = 0;
    }

    // If at end of queue and autoplay is active, fetch fresh tracks on the spot
    if (nextIdx === -1 && currentTrack && autoplayMode !== 'stop' && autoplayMode !== 'search_only') {
      const fresh = await fetchRelatedTracks(currentTrack, queue, searchQuery);
      if (fresh.length) {
        setSmartRecommendations(fresh);
        const appendedIdx = queue.length;
        setQueue((prev) => [...prev, ...fresh]);
        const nextTrack = fresh[0];
        if (!nativeMedia && audioRef.current && nextTrack?.previewUrl) {
          const nextUrl = nextTrack.previewUrl.startsWith('blob:')
            ? nextTrack.previewUrl
            : resolveApiUrl(
                nextTrack.previewUrl.startsWith('/api/')
                  ? nextTrack.previewUrl
                  : `/api/music/stream-proxy?url=${encodeURIComponent(nextTrack.previewUrl)}`
              );
          audioRef.current.src = nextUrl;
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        }
        setQueueIndex(appendedIdx);
        broadcastRoomAction('play_track', { track: nextTrack, positionSec: 0 });
        return;
      }
    }

    if (nextIdx >= 0) {
      const nextTrack = queue[nextIdx];
      setPlaybackError('');
      // Start next track immediately on the same audio element so mobile lock-screen session never drops
      if (!nativeMedia && audioRef.current && nextTrack?.previewUrl) {
        const nextUrl = nextTrack.previewUrl.startsWith('blob:')
          ? nextTrack.previewUrl
          : resolveApiUrl(
              nextTrack.previewUrl.startsWith('/api/')
                ? nextTrack.previewUrl
                : `/api/music/stream-proxy?url=${encodeURIComponent(nextTrack.previewUrl)}`
            );
        audioRef.current.src = nextUrl;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
      setQueueIndex(nextIdx);
      broadcastRoomAction('play_track', { track: nextTrack, positionSec: 0 });
    } else {
      setIsPlaying(false);
    }
  }, [queue, queueIndex, shuffle, repeatMode, autoplayMode, currentTrack, duration, searchQuery, fetchRelatedTracks, broadcastRoomAction]);

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;
  const handlePrevRef = useRef(null);

  useEffect(() => {
    if (!nativeMedia) return;
    const handles = [];
    const bind = async () => {
      handles.push(
        await nativeMedia.addListener('playbackState', (st) => {
          if (typeof st?.isPlaying === 'boolean') setIsPlaying(st.isPlaying);
          if (typeof st?.currentTime === 'number') setCurrentTime(st.currentTime);
          if (typeof st?.duration === 'number' && st.duration > 0) setDuration(st.duration);
        })
      );
      handles.push(await nativeMedia.addListener('trackEnded', () => handleNextRef.current?.(true)));
      handles.push(await nativeMedia.addListener('remoteNext', () => handleNextRef.current?.(false)));
      handles.push(await nativeMedia.addListener('remotePrev', () => handlePrevRef.current?.()));
      handles.push(
        await nativeMedia.addListener('playbackError', (err) => {
          setIsPlaying(false);
          setPlaybackError(err?.message || 'Song failed to load.');
        })
      );
    };
    bind();
    return () => {
      handles.forEach((h) => h?.remove?.());
    };
  }, [nativeMedia]);

  const handlePrev = () => {
    if (!queue.length) return;
    userInitiatedPlayRef.current = true;
    if (usingNativeExoPlayer && currentTime > 3) {
      nativeMedia.seekTo({ seconds: 0 }).catch(() => {});
      setCurrentTime(0);
      return;
    }
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    if (queueIndex > 0) setQueueIndex(queueIndex - 1);
    else if (queue.length > 1 || repeatMode === 'all') setQueueIndex(queue.length - 1);
  };
  handlePrevRef.current = handlePrev;

  // Media Session API: Lock-screen controls & background audio when phone screen is off
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album || 'RaeFlow Hi-Fi',
      artwork: [
        { src: currentTrack.cover || FALLBACK_COVER, sizes: '250x250', type: 'image/jpeg' },
        { src: currentTrack.coverXl || currentTrack.cover || FALLBACK_COVER, sizes: '512x512', type: 'image/jpeg' },
      ],
    });

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', () => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => { });
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
    navigator.mediaSession.setActionHandler('nexttrack', handleNext);
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (audioRef.current && typeof details.seekTime === 'number') {
        audioRef.current.currentTime = details.seekTime;
        setCurrentTime(details.seekTime);
      }
    });
  }, [currentTrack, isPlaying, handleNext]);

  // Update lock-screen progress bar
  useEffect(() => {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!duration || !Number.isFinite(duration) || currentTime > duration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate,
        position: Math.max(0, currentTime),
      });
    } catch {
      // Ignore if browser rejects state
    }
  }, [duration, Math.floor(currentTime), playbackRate]);

  // Keep audio playing smoothly when phone screen locks or app goes background
  useEffect(() => {
    const onVisibility = () => {
      if (isPlaying) {
        if (!isMobileBrowser) hifiEngine.resume();
        if (audioRef.current && audioRef.current.paused) {
          audioRef.current.play().catch(() => { });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isPlaying, isMobileBrowser]);

  const handleDownloadTrack = async (track, e) => {
    if (e) e.stopPropagation();
    if (!track || !track.previewUrl) return;
    const filename = `${track.title} - ${track.artist}`;
    const downloadUrl = track.previewUrl.startsWith('blob:')
      ? track.previewUrl
      : resolveApiUrl(
          track.previewUrl.startsWith('/api/')
            ? track.previewUrl
            : `/api/music/stream-proxy?url=${encodeURIComponent(track.previewUrl)}&download=1&filename=${encodeURIComponent(filename)}`
        );

    setDownloadedTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    if ('caches' in window && !track.previewUrl.startsWith('blob:')) {
      const cacheUrl = resolveApiUrl(
        track.previewUrl.startsWith('/api/')
          ? track.previewUrl
          : `/api/music/stream-proxy?url=${encodeURIComponent(track.previewUrl)}`
      );
      caches.open('raeflow-offline-v1').then((c) => c.add(cacheUrl).catch(() => { }));
    }

    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const toggleLike = (track, e) => {
    if (e) e.stopPropagation();
    setLikedTracks((prev) => {
      if (prev.some((t) => t.id === track.id)) {
        return prev.filter((t) => t.id !== track.id);
      }
      return [track, ...prev];
    });
  };

  const toggleFollowArtist = (artistName, e) => {
    e.stopPropagation();
    setFollowedArtists((prev) =>
      prev.includes(artistName) ? prev.filter((a) => a !== artistName) : [...prev, artistName]
    );
  };

  const createPlaylist = (e) => {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    const newList = {
      id: `list-${Date.now()}`,
      name,
      tracks: [],
    };
    setPlaylists((prev) => [...prev, newList]);
    setNewListName('');
    setShowNewListInput(false);
    setActivePlaylistId(newList.id);
    setView('playlist');
  };

  const deletePlaylist = (id, e) => {
    e.stopPropagation();
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    if (activePlaylistId === id) {
      setView('home');
      setActivePlaylistId(null);
    }
  };

  const addTrackToPlaylist = (playlistId, track) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        if (p.tracks.some((t) => t.id === track.id)) return p;
        return { ...p, tracks: [track, ...p.tracks] };
      })
    );
    setAddMenuTrack(null);
  };

  const handlePlayNext = (track) => {
    if (!track) return;
    setQueue((prev) => {
      if (!prev.length || queueIndex < 0) {
        setQueueIndex(0);
        return [track];
      }
      const next = [...prev];
      next.splice(queueIndex + 1, 0, track);
      return next;
    });
    setAddMenuTrack(null);
  };

  const handleAddToQueue = (track) => {
    if (!track) return;
    setQueue((prev) => {
      if (!prev.length) {
        setQueueIndex(0);
        return [track];
      }
      return [...prev, track];
    });
    setAddMenuTrack(null);
  };

  const highlightMatch = (text, query) => {
    const str = String(text || '');
    const q = String(query || '').trim();
    if (!q) return str;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = str.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <span key={idx} className="search-highlight">
          {part}
        </span>
      ) : (
        part
      )
    );
  };

  const removeTrackFromPlaylist = (playlistId, trackId, e) => {
    e.stopPropagation();
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) } : p
      )
    );
  };

  const moveTrackUpInPlaylist = (playlistId, idx, e) => {
    e.stopPropagation();
    if (idx <= 0) return;
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const copy = [...p.tracks];
        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
        return { ...p, tracks: copy };
      })
    );
  };

  const renamePlaylist = (playlist) => {
    const nextName = window.prompt('Rename playlist:', playlist.name);
    if (!nextName || !nextName.trim()) return;
    setPlaylists((prev) =>
      prev.map((p) => (p.id === playlist.id ? { ...p, name: nextName.trim() } : p))
    );
  };

  const duplicatePlaylist = (playlist) => {
    const copy = {
      id: `list-${Date.now()}`,
      name: `${playlist.name} (Copy)`,
      tracks: [...playlist.tracks],
    };
    setPlaylists((prev) => [...prev, copy]);
    setActivePlaylistId(copy.id);
  };

  const sharePlaylist = async (playlist) => {
    const summary = `🎵 ${playlist.name} on RaeFlow (${playlist.tracks.length} tracks)\n` +
      playlist.tracks.slice(0, 10).map((t, i) => `${i + 1}. ${t.title} — ${t.artist}`).join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setShareToast('Copied playlist to clipboard!');
      setTimeout(() => setShareToast(''), 2500);
    } catch {
      setShareToast('Share ready');
      setTimeout(() => setShareToast(''), 2500);
    }
  };

  const ensureAudioEqReady = () => {
    if (audioRef.current) {
      hifiEngine.init(audioRef.current);
      hifiEngine.resume();
    }
  };

  const handleToggleHiFi = () => {
    ensureAudioEqReady();
    const next = !hifiEnabled;
    setHifiEnabled(next);
    hifiEngine.setHiFiMode(next);
  };

  const handleSelectPreset = (name) => {
    ensureAudioEqReady();
    setActivePreset(name);
    const presetGains = EQ_PRESETS[name] || EQ_PRESETS.Flat;
    setEqGains([...presetGains]);
    hifiEngine.applyPreset(presetGains);
  };

  const handleChangeBand = (idx, db) => {
    ensureAudioEqReady();
    setActivePreset('Custom');
    const next = [...eqGains];
    next[idx] = db;
    setEqGains(next);
    hifiEngine.setBandGain(idx, db);
  };

  const handleLocalFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const imported = await Promise.all(
      files.map(async (file) => {
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const meta = await inspectLocalAudioFile(file);
        return {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: cleanName,
          artist: 'Local Audio File',
          album: meta.isHiRes ? 'Hi-Res Master' : meta.isLossless ? 'Lossless Audio' : 'My Device',
          cover: FALLBACK_COVER,
          coverXl: FALLBACK_COVER,
          duration: 0,
          previewUrl: URL.createObjectURL(file),
          isFullTrack: true,
          isLossless: meta.isLossless,
          isHiRes: meta.isHiRes,
          codec: meta.codec,
          sampleRate: meta.sampleRate,
          bitDepth: meta.bitDepth,
          source: meta.isLossless ? 'Local Lossless' : 'Local Audio',
          qualityLabel: meta.qualityLabel,
        };
      })
    );
    setDeviceTracks((prev) => [...imported, ...prev]);
    playTrackFromList(imported[0], imported);
    e.target.value = '';
  };

  // Desktop Keyboard Shortcuts (Space, Arrows, /, M, L, F)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === '/') {
        e.preventDefault();
        setView('search');
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'l') {
        setShowLyricsDrawer((s) => !s);
      } else if (e.key.toLowerCase() === 'f' && currentTrack) {
        setImmersiveMode((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, isPlaying, handleNext]);

  // Feed bass/mids/highs from Web Audio AnalyserNode into Tidewave WebGL shaders
  useEffect(() => {
    let rafId;
    const tick = () => {
      const freq = hifiEngine.getFrequencyData();
      if (freq && isPlaying) {
        let bass = 0;
        let mids = 0;
        let highs = 0;
        for (let i = 0; i < 10; i++) bass += freq[i];
        for (let i = 10; i < 42; i++) mids += freq[i];
        for (let i = 42; i < 96; i++) highs += freq[i];
        audioBandsRef.current = {
          bass: bass / (10 * 255),
          mids: mids / (32 * 255),
          highs: highs / (54 * 255),
        };
      } else {
        audioBandsRef.current = {
          bass: audioBandsRef.current.bass * 0.9,
          mids: audioBandsRef.current.mids * 0.9,
          highs: audioBandsRef.current.highs * 0.9,
        };
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const playTidewaveAlbum = async (album, trackIdx = 0) => {
    setActiveAlbumShader(album.shaderIndex);
    if (SCENES[album.shaderIndex]) setActiveScene(SCENES[album.shaderIndex].id);
    setShowLanding(false);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(album.query)}&fullOnly=1`);
      const data = await res.json();
      const tracks = data.tracks || [];
      if (tracks.length > 0) {
        const chosen = tracks[trackIdx % tracks.length];
        playTrackFromList(chosen, tracks);
      }
    } catch { }
  };

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId);
  const heroTrack = latestData.fullTracks[0] || latestData.chartTracks[0] || latestData.latestHits[0];

  const renderTrackCards = (tracks, horizontalMobile = false) => (
    <div className={`card-grid ${horizontalMobile ? 'h-scroll-mobile' : ''}`}>
      {tracks.map((track) => {
        const playingThis = currentTrack?.id === track.id;
        const displayTitle = cleanTrackTitle(track.title, track.artist);
        return (
          <div
            key={track.id}
            className={`track-card ${playingThis ? 'playing' : ''}`}
            style={{ padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            onClick={() => playTrackFromList(track, tracks)}
          >
            <div>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <TrackCover src={track.coverXl || track.cover} alt={displayTitle} size="100%" radius={14} />
                <button
                  className="glass-circle-btn"
                  style={{
                    position: 'absolute',
                    right: 8,
                    bottom: 8,
                    width: 36,
                    height: 36,
                    background: playingThis ? '#DCB4E8' : 'rgba(6,7,15,0.72)',
                    color: playingThis ? '#06070f' : '#fff',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (playingThis) togglePlay();
                    else playTrackFromList(track, tracks);
                  }}
                >
                  {playingThis && isPlaying ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
                </button>
              </div>
              <div className="track-title" style={{ fontSize: 14 }}>{displayTitle}</div>
              <div className="track-artist">{track.artist}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: 8, gap: 2 }}>
              <button
                className="icon-btn"
                style={{ padding: 4, color: downloadedIds.has(track.id) ? '#DCB4E8' : undefined }}
                title="Download"
                onClick={(e) => handleDownloadTrack(track, e)}
              >
                <Download size={14} />
              </button>
              <button
                className="icon-btn"
                style={{ padding: 4 }}
                title="Add to My List"
                onClick={(e) => {
                  e.stopPropagation();
                  setAddMenuTrack(track);
                }}
              >
                <ListPlus size={15} />
              </button>
              <button
                className="icon-btn"
                style={{ padding: 4, color: likedIds.has(track.id) ? '#DCB4E8' : undefined }}
                title="Like"
                onClick={(e) => toggleLike(track, e)}
              >
                <Heart size={15} fill={likedIds.has(track.id) ? '#DCB4E8' : 'none'} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderTrackTable = (tracks, playlistIdToRemove = null, highlightQuery = '') => (
    <div className="track-list">
      {tracks.map((track, i) => {
        const playingThis = currentTrack?.id === track.id;
        const displayTitle = cleanTrackTitle(track.title, track.artist);
        return (
          <div
            key={`${track.id}-${i}`}
            className={`track-row ${playingThis ? 'playing' : ''}`}
            onClick={() => playTrackFromList(track, tracks)}
          >
            <span
              className="col-index"
              style={{
                textAlign: 'center',
                color: playingThis ? '#DCB4E8' : 'rgba(255,255,255,0.45)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {playingThis && isPlaying ? '▶' : i + 1}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <TrackCover src={track.cover} alt={displayTitle} size={42} radius={10} />
              <div style={{ minWidth: 0 }}>
                <div className="track-title" style={{ color: playingThis ? '#DCB4E8' : '#f5f3f8' }}>
                  {highlightQuery ? highlightMatch(displayTitle, highlightQuery) : displayTitle}
                </div>
                <div className="track-artist">
                  {highlightQuery ? highlightMatch(track.artist, highlightQuery) : track.artist}
                </div>
              </div>
            </div>
            <div className="col-album track-artist">{track.album}</div>
            <div className="col-quality" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
              <button
                className="icon-btn"
                style={{ color: downloadedIds.has(track.id) ? '#34d399' : undefined }}
                title="Download"
                onClick={(e) => handleDownloadTrack(track, e)}
              >
                <Download size={15} />
              </button>
              <button
                className="icon-btn"
                title="Add to My List"
                onClick={(e) => {
                  e.stopPropagation();
                  setAddMenuTrack(track);
                }}
              >
                <ListPlus size={16} />
              </button>
              <button
                className="icon-btn"
                style={{ color: likedIds.has(track.id) ? '#f472b6' : undefined }}
                onClick={(e) => toggleLike(track, e)}
              >
                <Heart size={16} fill={likedIds.has(track.id) ? '#f472b6' : 'none'} />
              </button>
              {playlistIdToRemove ? (
                <>
                  {i > 0 && (
                    <button
                      className="icon-btn"
                      title="Move up"
                      onClick={(e) => moveTrackUpInPlaylist(playlistIdToRemove, i, e)}
                    >
                      <ArrowUp size={14} />
                    </button>
                  )}
                  <button
                    className="icon-btn"
                    title="Remove from list"
                    onClick={(e) => removeTrackFromPlaylist(playlistIdToRemove, track.id, e)}
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="glass-circle-btn"
                  style={{ width: 32, height: 32 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (playingThis) togglePlay();
                    else playTrackFromList(track, tracks);
                  }}
                >
                  {playingThis && isPlaying ? <Pause size={14} /> : <Play size={14} fill="#fff" />}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const audioElements = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.alac,.aiff,.wma,.webm"
        multiple
        style={{ display: 'none' }}
        onChange={handleLocalFiles}
      />
      <audio ref={preloadRef} preload="auto" style={{ display: 'none' }} />
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        playsInline
        preload="auto"
        onPlay={() => {
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          setIsPlaying(true);
          setPlaybackError('');
        }}
        onPause={() => {
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          setIsPlaying(false);
        }}
        onPlaying={() => {
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          setIsPlaying(true);
          setPlaybackError('');
        }}
        onStalled={(e) => {
          const el = e.currentTarget;
          if (!el || el.paused) return;
          const stuckAt = el.currentTime;
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          stallTimerRef.current = setTimeout(() => {
            if (el && !el.paused && Math.abs(el.currentTime - stuckAt) < 0.25) {
              const t = el.currentTime;
              el.load();
              el.currentTime = t;
              el.play().catch(() => { });
            }
          }, 4000);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setPlaybackError('');
          setDuration(e.currentTarget.duration);
          if (resumeSeekRef.current > 0 && e.currentTarget.duration > resumeSeekRef.current) {
            e.currentTarget.currentTime = resumeSeekRef.current;
            resumeSeekRef.current = 0;
          }
        }}
        onError={(e) => {
          const el = e.currentTarget;
          if (currentTrack?.previewUrl && el.src.includes('/api/music/stream-proxy')) {
            el.removeAttribute('crossorigin');
            el.src = currentTrack.previewUrl;
            el.play()
              .then(() => {
                setIsPlaying(true);
                setPlaybackError('');
              })
              .catch(() => {
                setIsPlaying(false);
                setPlaybackError('Song failed to load. Check your connection.');
              });
          } else {
            setIsPlaying(false);
            setPlaybackError('Song failed to load. Check your connection.');
          }
        }}
        onEnded={() => handleNext(true)}
      />
      {playbackError && (
        <div
          style={{
            position: 'fixed',
            bottom: 148,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 950,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 14,
            background: 'rgba(18, 16, 30, 0.96)',
            border: '1px solid rgba(220, 180, 232, 0.35)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
            color: '#f5f3f8',
            fontSize: 13,
            maxWidth: '90vw',
          }}
        >
          <span>{playbackError}</span>
          <button
            type="button"
            className="btn-primary"
            style={{ minHeight: 36, padding: '4px 12px', fontSize: 12 }}
            onClick={() => {
              setPlaybackError('');
              if (audioRef.current) {
                audioRef.current.load();
                audioRef.current
                  .play()
                  .then(() => setIsPlaying(true))
                  .catch(() => setPlaybackError('Song failed to load. Check your connection.'));
              }
            }}
          >
            Retry
          </button>
        </div>
      )}
    </>
  );

  const resolvedScene =
    activeScene === 'auto'
      ? currentTrack
        ? sceneFor(currentTrack)
        : SCENES[activeAlbumShader]?.id || 'aurora'
      : activeScene;

  const resolvedPhotoBg =
    activeScene === 'auto' && PHOTO_BACKGROUNDS.length > 0
      ? currentTrack
        ? photoBgFor(currentTrack)
        : PHOTO_BACKGROUNDS[0]
      : '';

  const navPalette = useMemo(() => {
    const palettes = [
      ['#dcb4e8', '#93c5fd'], // lilac-blue
      ['#5eead4', '#38bdf8'], // aurora teal
      ['#f472b6', '#a855f7'], // prism rose-violet
      ['#e2e8f0', '#94a3b8'], // silver wave
      ['#fb7185', '#fb923c'], // crimson-ember
      ['#a78bfa', '#60a5fa'], // indigo-sky
      ['#34d399', '#2dd4bf'], // emerald-mint
      ['#fbbf24', '#f472b6'], // gold-magenta
    ];
    const key = resolvedPhotoBg || resolvedScene || 'aurora';
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    const [a, b] = palettes[h % palettes.length];
    return {
      '--nav-accent': a,
      '--nav-accent-2': b,
      '--nav-border': `${a}44`,
    };
  }, [resolvedPhotoBg, resolvedScene]);

  const renderScreen = () => {
    // Strict Auth Gate or Landing Page
    if (authScreen === 'taste' && authSession?.user) {
      const candidateArtists = Array.from(
        new Set([
          ...trendingArtists.map((a) => a.name),
          'Arijit Singh',
          'The Weeknd',
          'Dua Lipa',
          'Anirudh Ravichander',
          'Taylor Swift',
          'Shreya Ghoshal',
          'AR Rahman',
          'Billie Eilish',
        ])
      ).slice(0, 12);
      const togglePick = (name) =>
        setPickedArtists((prev) =>
          prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
        );
      const finishTaste = () => {
        if (pickedArtists.length) {
          setFollowedArtists((prev) => Array.from(new Set([...prev, ...pickedArtists])));
        }
        setAuthScreen('landing');
        setShowLanding(false);
        setView('home');
      };
      return (
        <div className="app-shell" style={{ display: 'block', padding: 0, overflowY: 'auto' }}>
          <TideBackground scene={resolvedScene} bassRef={audioBandsRef} dim={0.35} />
          <div
            style={{
              position: 'relative',
              zIndex: 5,
              minHeight: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}
          >
            <div
              className="glass"
              style={{
                width: '100%',
                maxWidth: 640,
                borderRadius: 24,
                padding: '32px 28px',
              }}
            >
              <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#dcb4e8', fontWeight: 700, marginBottom: 8 }}>
                Personalize RaeFlow
              </div>
              <h1 style={{ margin: '0 0 8px', fontSize: 28, fontWeight: 800 }}>
                Pick artists you like
              </h1>
              <p style={{ margin: '0 0 22px', fontSize: 14, color: 'rgba(255,255,255,0.68)' }}>
                Pick at least 3 artists to shape your Home recommendations and Smart Shuffle ({pickedArtists.length}/3).
              </p>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  marginBottom: 26,
                }}
              >
                {candidateArtists.map((name) => {
                  const selected = pickedArtists.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => togglePick(name)}
                      className={selected ? 'btn-primary' : 'btn-ghost'}
                      style={{
                        borderRadius: 999,
                        padding: '10px 18px',
                        fontSize: 13.5,
                        fontWeight: 600,
                      }}
                    >
                      {selected ? `✓ ${name}` : name}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={pickedArtists.length < 3}
                  style={{ opacity: pickedArtists.length < 3 ? 0.5 : 1 }}
                  onClick={finishTaste}
                >
                  {pickedArtists.length < 3
                    ? `Pick ${3 - pickedArtists.length} more`
                    : `Continue (${pickedArtists.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (authScreen === 'guest-room' && !authSession?.user) {
      return (
        <div className="app-shell" style={{ display: 'block', padding: 0, overflowY: 'auto' }}>
          <TideBackground scene={resolvedScene} imageUrl={resolvedPhotoBg} bassRef={audioBandsRef} dim={0.32} />
          <div style={{ position: 'relative', zIndex: 5, maxWidth: 1100, margin: '0 auto', padding: '16px 16px 110px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
              <button type="button" className="btn-secondary" onClick={() => setAuthScreen('landing')}>
                Back
              </button>
              <span style={{ fontWeight: 800, fontSize: 16 }}>Guest Listening Room</span>
              <button type="button" className="btn-primary" onClick={() => setAuthScreen('signup')}>
                Sign up free
              </button>
            </div>
            <LiveRooms
              memberId={deviceIdRef.current}
              userName={userName}
              currentTrack={currentTrack}
              audioBandsRef={audioBandsRef}
              initialRoomCode={initialRoomCode}
              onSyncRoomTrack={(track, offsetSec) => {
                resumeSeekRef.current = offsetSec || 0;
                playTrackFromList(track, [track]);
              }}
              onSyncRoomPlayback={({ track, isPlaying: shouldPlay, offsetSec }) => {
                if (track?.id !== currentTrack?.id) {
                  resumeSeekRef.current = offsetSec || 0;
                  playTrackFromList(track, [track]);
                } else if (audioRef.current) {
                  const drift = Math.abs((audioRef.current.currentTime || 0) - (offsetSec || 0));
                  if (drift > 2.2) audioRef.current.currentTime = offsetSec || 0;
                  if (shouldPlay && audioRef.current.paused) {
                    userInitiatedPlayRef.current = true;
                    audioRef.current.play().catch(() => {});
                  } else if (!shouldPlay && !audioRef.current.paused) {
                    audioRef.current.pause();
                  }
                }
              }}
            />
          </div>
        </div>
      );
    }

    if (!authSession?.user && authScreen !== 'landing') {
      const wasSignup = authScreen === 'signup';
      return (
        <div className="app-shell" style={{ display: 'block', padding: 0, overflowY: 'auto' }}>
          <TideBackground scene="violet" bassRef={audioBandsRef} dim={0.28} />
          <div style={{ position: 'relative', zIndex: 5 }}>
            <AuthPage
              mode={authScreen}
              onSwitchMode={(m) => setAuthScreen(m)}
              onBack={() => setAuthScreen('landing')}
              onGuestMode={() => setAuthScreen('guest-room')}
              onAuthSuccess={async () => {
                await loadCloudState();
                setShowLanding(false);
                if (wasSignup) {
                  setAuthScreen('taste');
                } else {
                  setView('home');
                }
              }}
            />
          </div>
        </div>
      );
    }

    if (authScreen === 'downloads' && !authSession?.user) {
      return (
        <div className="app-shell" style={{ display: 'block', padding: 0, overflowY: 'auto' }}>
          <TideBackground scene="aurora" bassRef={audioBandsRef} dim={0.28} />
          <div style={{ position: 'relative', zIndex: 5, padding: 18, maxWidth: 860, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <button type="button" className="btn-secondary" onClick={() => setAuthScreen('landing')}>
                ← Back
              </button>
              <span style={{ fontWeight: 800, fontSize: 16 }}>Native App & Releases</span>
              <span />
            </div>
            <NativeDownloadsView />
          </div>
        </div>
      );
    }

    if (showLanding || !authSession?.user) {
      return (
        <div className="app-shell" style={{ display: 'block', padding: 0, overflowY: 'auto' }}>
          <TideBackground scene="aurora" bassRef={audioBandsRef} dim={0.18} />
          <LandingPage
            isSignedIn={Boolean(authSession?.user)}
            onChangeAlbumShader={setActiveAlbumShader}
            trendingTracks={
              latestData.chartTracks.length
                ? latestData.chartTracks.slice(0, 12)
                : latestData.fullTracks.slice(0, 12)
            }
            onPlayTrendingTrack={(track, list) => {
              if (!authSession?.user) return setAuthScreen('login');
              playTrackFromList(track, list);
              setShowLanding(false);
            }}
            onPlayMusic={() => {
              if (!authSession?.user) return setAuthScreen('login');
              playTidewaveAlbum(TIDEWAVE_ALBUMS[0], 0);
            }}
            onOpenPlayer={() => {
              if (!authSession?.user) return setAuthScreen('login');
              setShowLanding(false);
              setView('home');
            }}
            onPlayAlbum={(album) => {
              if (!authSession?.user) return setAuthScreen('login');
              playTidewaveAlbum(album, 0);
            }}
            onPlayTrackInAlbum={(album, idx) => {
              if (!authSession?.user) return setAuthScreen('login');
              playTidewaveAlbum(album, idx);
            }}
            onLogin={() => setAuthScreen('login')}
            onSignup={() => setAuthScreen('signup')}
            onJoinGuestRoom={() => setAuthScreen('guest-room')}
            onOpenDownloads={() => setAuthScreen('downloads')}
          />
        </div>
      );
    }

    // Full-Screen Visualizer Mode (only WebGL shader background + controls)
    if (visualizerOnly) {
      return (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 24 }}>
          <TideBackground scene={resolvedScene} imageUrl={resolvedPhotoBg} bassRef={audioBandsRef} dim={0.18} />
          <div style={{ position: 'relative', zIndex: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className={`filter-pill ${activeScene === 'auto' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setActiveScene('auto')}
              >
                Auto
              </button>
              {SCENES.map((sc) => (
                <button
                  key={sc.id}
                  className={`filter-pill ${resolvedScene === sc.id && activeScene !== 'auto' ? 'active' : ''}`}
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  onClick={() => setActiveScene(sc.id)}
                >
                  {sc.name}
                </button>
              ))}
            </div>
            <button className="btn-secondary" onClick={() => setVisualizerOnly(false)}>
              Exit Visualizer
            </button>
          </div>

          <div style={{ position: 'relative', zIndex: 5, maxWidth: 540, width: '100%', margin: '0 auto', padding: 20, borderRadius: 22, background: 'rgba(10,11,20,0.6)', backdropFilter: 'blur(22px)', border: '1px solid rgba(220,180,232,0.22)' }}>
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{currentTrack?.title || 'RaeFlow Visualizer'}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.68)' }}>{currentTrack?.artist || 'Select a track to react with the waves'}</div>
            </div>
            <div className="progress-row" style={{ maxWidth: '100%', marginBottom: 12 }}>
              <span>{formatTime(currentTime)}</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={(e) => {
                  const t = parseFloat(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
              />
              <span>{formatTime(duration)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
              <button className={`icon-btn ${shuffle ? 'active' : ''}`} onClick={() => setShuffle((s) => !s)}><Shuffle size={17} /></button>
              <button className="glass-circle-btn" onClick={handlePrev}><SkipBack size={18} /></button>
              <button className="play-main-btn" onClick={togglePlay}>
                {isPlaying ? <Pause size={18} fill="#06070f" /> : <Play size={18} fill="#06070f" />}
              </button>
              <button className="glass-circle-btn" onClick={handleNext}><SkipForward size={18} /></button>
              <button className={`icon-btn ${repeatMode !== 'off' ? 'active' : ''}`} onClick={() => setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))}><Repeat size={17} /></button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="app-shell" style={navPalette}>
        <TideBackground scene={resolvedScene} imageUrl={resolvedPhotoBg} bassRef={audioBandsRef} dim={0.34} />

        {/* SIDEBAR */}
        <aside className="sidebar">
          <div className="brand-row">
            <div className="brand-logo" style={{ cursor: 'pointer' }} onClick={() => setShowLanding(true)} title="Back to RaeFlow Landing">
              <div className="brand-icon">
                <Disc3 size={20} />
              </div>
              <span>RaeFlow</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="hifi-pill">HI-RES</span>
              <button
                className="glass-circle-btn"
                style={{ width: 30, height: 30 }}
                onClick={() => setShowProfileModal(true)}
                title="Profile & Settings"
              >
                <User size={14} />
              </button>
            </div>
          </div>

          <nav className="nav-section">
            <button
              className={`nav-btn ${view === 'home' ? 'active' : ''}`}
              onClick={() => setView('home')}
            >
              <Home size={18} /> Home
            </button>
            <button
              className={`nav-btn ${view === 'search' ? 'active' : ''}`}
              onClick={() => {
                setView('search');
                setTimeout(() => searchInputRef.current?.focus(), 60);
              }}
            >
              <Search size={18} /> Search
            </button>
            <button
              className={`nav-btn ${view === 'liked' ? 'active' : ''}`}
              onClick={() => setView('liked')}
            >
              <Heart size={18} /> Liked songs ({likedTracks.length})
            </button>
            <button
              className="nav-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={18} /> Add your music
            </button>
            <button
              className={`nav-btn ${view === 'downloads' ? 'active' : ''}`}
              onClick={() => setView('downloads')}
            >
              <Download size={18} /> Get Native App
            </button>
            <button
              className="nav-btn"
              onClick={() => setVisualizerOnly(true)}
            >
              <Sparkles size={18} /> Visualizer
            </button>
            <button
              className={`nav-btn ${view === 'rooms' ? 'active' : ''}`}
              onClick={() => setView('rooms')}
            >
              <Radio size={18} /> Live Rooms
            </button>
            <button
              className={`nav-btn ${view === 'explore' ? 'active' : ''}`}
              onClick={() => setView('explore')}
            >
              <Compass size={18} /> Explore
            </button>
            <button
              className={`nav-btn ${view === 'recent' ? 'active' : ''}`}
              onClick={() => setView('recent')}
            >
              <Clock size={18} /> Recently Played
            </button>
            <button
              className={`nav-btn ${view === 'mood' ? 'active' : ''}`}
              onClick={() => setView('mood')}
            >
              <Wand2 size={18} /> AI Mood
            </button>
          </nav>

          <div className="mylist-header">
            <span>My List</span>
            <div style={{ display: 'flex', gap: 2 }}>
              <button
                className="icon-btn"
                title="Play local MP3 / FLAC / WAV full songs"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
              </button>
              <button
                className="icon-btn"
                title="Create new list"
                onClick={() => setShowNewListInput((s) => !s)}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          {showNewListInput && (
            <form onSubmit={createPlaylist} style={{ padding: '0 12px 10px', display: 'flex', gap: 6 }}>
              <input
                autoFocus
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New list name..."
                style={{
                  flex: 1,
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  borderRadius: 10,
                  padding: '7px 10px',
                  color: '#fff',
                  fontSize: 12.5,
                  outline: 'none',
                }}
              />
              <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: 12 }}>
                Add
              </button>
            </form>
          )}

          <div className="playlist-scroll">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className={`playlist-item ${view === 'playlist' && activePlaylistId === pl.id ? 'active' : ''}`}
                onClick={() => {
                  setActivePlaylistId(pl.id);
                  setView('playlist');
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <ListMusic size={15} color="rgba(255,255,255,0.65)" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {pl.name}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>{pl.tracks.length}</span>
                  <button
                    className="icon-btn"
                    style={{ padding: 3 }}
                    onClick={(e) => deletePlaylist(pl.id, e)}
                    title="Delete list"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: '0 12px 12px' }}>
            {authSession?.user ? (
              <div style={{ fontSize: 11.5, color: '#6ee7b7', padding: '6px 8px', borderRadius: 10, background: 'rgba(52,211,153,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userName}</span>
                <button onClick={handleSignOut} style={{ background: 'none', border: 'none', color: '#f472b6', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  Out
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button className="btn-secondary" style={{ justifyContent: 'center', padding: '7px 8px', fontSize: 12 }} onClick={() => setView('login')}>
                  Log In
                </button>
                <button className="btn-primary" style={{ justifyContent: 'center', padding: '7px 8px', fontSize: 12 }} onClick={() => setView('signup')}>
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="main-view">

          {/* Mobile Brand Bar — logo, name, and one Settings button */}
          <div className="mobile-brand-bar">
            <div className="brand-logo" style={{ fontSize: 18 }}>
              <div className="brand-icon" style={{ width: 32, height: 32, borderRadius: 10 }}>
                <Disc3 size={17} />
              </div>
              <span>RaeFlow</span>
              {currentTrack?.isHiRes && <span className="hifi-pill">HI-RES</span>}
            </div>
            <button
              className="glass-circle-btn"
              style={{ width: 44, height: 44 }}
              onClick={() => setView('profile')}
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={18} />
            </button>
          </div>

          <header className="topbar">
            <div className="search-box">
              <Search size={16} color="rgba(255,255,255,0.55)" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onFocus={() => setView('search')}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (view !== 'search') setView('search');
                }}
                placeholder="Search music"
              />
              {searchQuery && (
                <button
                  className="icon-btn"
                  style={{ padding: 4 }}
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  ×
                </button>
              )}
              <button className="ai-mode-btn" onClick={() => setView('mood')}>
                <Sparkles size={13} /> AI Mood
              </button>
            </div>

            <div className="topbar-actions-desktop" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {currentTrack?.isHiRes && <span className="hifi-pill">HI-RES</span>}
              <button
                className="glass-circle-btn"
                style={{ width: 44, height: 44 }}
                onClick={() => setView('profile')}
                title="Settings"
                aria-label="Settings"
              >
                <Settings size={18} />
              </button>
            </div>
          </header>

          <div className="content-scroll" style={{ position: 'relative', zIndex: 2 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={`${view}-${activePlaylistId || ''}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {view === 'home' && (
                  <>
                    {remotePlayback?.currentTrack && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 14px',
                          borderRadius: 14,
                          background: 'linear-gradient(135deg, rgba(16,185,129,0.18), rgba(6,182,212,0.15))',
                          border: '1px solid rgba(52,211,153,0.35)',
                          marginBottom: 16,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#6ee7b7', textTransform: 'uppercase' }}>
                            Playing on {remotePlayback.deviceLabel || 'another device'}
                          </div>
                          <div className="track-title" style={{ fontSize: 13.5 }}>
                            {remotePlayback.currentTrack.title} — {remotePlayback.currentTrack.artist}
                          </div>
                        </div>
                        <button
                          className="btn-primary"
                          style={{ padding: '7px 14px', fontSize: 12, flexShrink: 0 }}
                          onClick={handleContinueRemotePlayback}
                        >
                          Play Here
                        </button>
                      </div>
                    )}

                    <div style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.58)', fontWeight: 500, marginBottom: 4 }}>
                        {(() => {
                          const h = new Date().getHours();
                          const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
                          return `${greet}, ${userName} ✨`;
                        })()}
                      </div>
                      <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>
                        Listen to what moves you
                      </h1>
                    </div>

                    <div className="filter-pills">
                      {HOME_FILTERS.map((f) => (
                        <button
                          key={f}
                          className={`filter-pill ${homeFilter === f ? 'active' : ''}`}
                          onClick={() => setHomeFilter(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>

                    {/* Curated & Trending Hero Card */}
                    <section className="curated-hero">
                      <div style={{ position: 'relative', zIndex: 2, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span className="hifi-pill">Hi-Res Mix</span>
                        </div>
                        <h2
                          style={{
                            margin: '0 0 6px',
                            fontSize: 22,
                            fontWeight: 800,
                            letterSpacing: '-0.02em',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          Discover Weekly
                        </h2>
                        <p
                          style={{
                            margin: '0 0 16px',
                            color: 'rgba(255,255,255,0.78)',
                            fontSize: 13.5,
                            maxWidth: 460,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {heroTrack
                            ? `Featuring "${heroTrack.title}" by ${heroTrack.artist} and live global chart toppers.`
                            : 'Loading fresh global Hi-Fi tracks and latest releases...'}
                        </p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <button
                            className="btn-primary"
                            onClick={() => {
                              const mix = fullOnly
                                ? latestData.fullTracks
                                : [...latestData.fullTracks, ...latestData.chartTracks];
                              if (mix.length) playTrackFromList(mix[0], mix);
                            }}
                          >
                            <Play size={16} fill="#090812" /> Play Mix
                          </button>
                          {heroTrack && (
                            <>
                              <button className="glass-circle-btn" onClick={(e) => toggleLike(heroTrack, e)} title="Like">
                                <Heart
                                  size={17}
                                  fill={likedIds.has(heroTrack.id) ? '#f472b6' : 'none'}
                                  color={likedIds.has(heroTrack.id) ? '#f472b6' : '#fff'}
                                />
                              </button>
                              <button
                                className="glass-circle-btn"
                                onClick={() => setAddMenuTrack(heroTrack)}
                                title="Add to My List"
                              >
                                <ListPlus size={17} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      {heroTrack && (
                        <div className="hero-art-stack">
                          <img src={heroTrack.coverXl || heroTrack.cover || FALLBACK_COVER} alt={heroTrack.title} onError={onImgError} />
                        </div>
                      )}
                    </section>

                    {/* Trending Artists (Image 2 inspired) */}
                    {trendingArtists.length > 0 && (
                      <>
                        <div className="section-header">
                          <h2 className="section-title">Trending Artists</h2>
                          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>Live Charts</span>
                        </div>
                        <div className="artists-row">
                          {trendingArtists.map((art) => {
                            const isFollowing = followedSet.has(art.name);
                            return (
                              <div
                                key={art.name}
                                className="artist-card"
                                onClick={() => openArtistProfile(art.name, art.cover)}
                              >
                                <img src={art.cover || FALLBACK_COVER} alt={art.name} loading="lazy" onError={onImgError} />
                                <div className="track-title" style={{ width: '100%' }}>
                                  {art.name}
                                </div>
                                <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.5)' }}>{art.source}</div>
                                <button
                                  className={`follow-pill ${isFollowing ? 'following' : ''}`}
                                  onClick={(e) => toggleFollowArtist(art.name, e)}
                                >
                                  {isFollowing ? 'Following' : 'Follow'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {/* Top Daily Playlists / Tracks */}
                    <div className="section-header">
                      <h2 className="section-title">
                        {homeFilter === 'All' ? 'Top Daily Tracks' : `${homeFilter} Tracks`}
                      </h2>
                      <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>
                        {filteredDailyTracks.length} songs
                      </span>
                    </div>
                    {syncing && filteredDailyTracks.length === 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {[1, 2, 3, 4].map((n) => (
                          <div key={n} className="skeleton" style={{ height: 62 }} />
                        ))}
                      </div>
                    ) : (
                      renderTrackTable(filteredDailyTracks)
                    )}

                    {latestData.fullTracks.length > 0 && homeFilter === 'All' && (
                      <>
                        <div className="section-header">
                          <h2 className="section-title">New Releases & Full Tracks</h2>
                        </div>
                        {renderTrackCards(latestData.fullTracks.slice(0, 10), true)}
                      </>
                    )}

                    {recentTracks.length > 0 && homeFilter === 'All' && (
                      <>
                        <div className="section-header">
                          <h2 className="section-title">Recently Played</h2>
                          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>Jump back in</span>
                        </div>
                        {renderTrackCards(recentTracks.slice(0, 8), true)}
                      </>
                    )}
                  </>
                )}

                {view === 'downloads' && <NativeDownloadsView />}

                {view === 'rooms' && (
                  <LiveRooms
                    memberId={deviceIdRef.current}
                    userName={userName}
                    currentTrack={currentTrack}
                    audioBandsRef={audioBandsRef}
                    initialRoomCode={initialRoomCode}
                    onRoomMembershipChange={(info) => { activeRoomRef.current = info; }}
                    onSyncRoomTrack={(track, offsetSec) => {
                      resumeSeekRef.current = offsetSec || 0;
                      playTrackFromList(track, [track], { fromRoomSync: true });
                    }}
                    onSyncRoomPlayback={({ track, isPlaying: shouldPlay, offsetSec }) => {
                      if (track?.id !== currentTrack?.id) {
                        resumeSeekRef.current = offsetSec || 0;
                        playTrackFromList(track, [track], { fromRoomSync: true });
                      } else if (audioRef.current) {
                        const drift = Math.abs((audioRef.current.currentTime || 0) - (offsetSec || 0));
                        if (drift > 2.2) audioRef.current.currentTime = offsetSec || 0;
                        if (shouldPlay && audioRef.current.paused) {
                          userInitiatedPlayRef.current = true;
                          audioRef.current.play().catch(() => {});
                        } else if (!shouldPlay && !audioRef.current.paused) {
                          audioRef.current.pause();
                        }
                      }
                    }}
                  />
                )}

                {view === 'mood' && (
                  <MoodAssistant
                    onPlayMoodTracks={(tracks) => {
                      playTrackFromList(tracks[0], tracks);
                    }}
                    onSaveAsPlaylist={(name, tracks) => {
                      const newList = {
                        id: `list-${Date.now()}`,
                        name,
                        note: 'Generated by RaeFlow AI',
                        tracks: [...tracks],
                      };
                      setPlaylists((prev) => [...prev, newList]);
                      setActivePlaylistId(newList.id);
                      setView('playlist');
                    }}
                    onVoiceCommand={(cmd) => {
                      if (cmd === 'pause') {
                        audioRef.current?.pause();
                        setIsPlaying(false);
                      } else if (cmd === 'play') {
                        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => { });
                      } else if (cmd === 'next') {
                        handleNext();
                      } else if (cmd === 'prev') {
                        handlePrev();
                      }
                    }}
                  />
                )}

                {view === 'explore' && (
                  <>
                    <h2 className="section-title" style={{ marginBottom: 14 }}>
                      Explore by Genre & Mood
                    </h2>
                    <div className="genre-pills">
                      {GENRES.map((g) => (
                        <button
                          key={g}
                          className={`genre-pill ${selectedGenre === g ? 'active' : ''}`}
                          onClick={() => setSelectedGenre(g)}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                    {genreLoading ? (
                      <div style={{ color: 'rgba(255,255,255,0.6)', padding: 24 }}>
                        Loading {selectedGenre} Hi-Fi tracks...
                      </div>
                    ) : (
                      renderTrackCards(genreTracks)
                    )}
                  </>
                )}

                {view === 'search' && (() => {
                  const q = searchQuery.trim().toLowerCase();
                  const localPool = [
                    ...TIDEWAVE_ALBUMS.flatMap((a) =>
                      a.tracks.map((t, idx) => ({
                        id: `tw-${a.id}-${idx}`,
                        title: t.title,
                        artist: a.artist || 'RaeFlow',
                        album: a.title,
                        mood: a.mood,
                        isFullTrack: true,
                      }))
                    ),
                    ...latestData.fullTracks,
                    ...latestData.chartTracks,
                    ...latestData.latestHits,
                  ];
                  const localMatches = q
                    ? localPool.filter(
                      (t, idx, arr) =>
                        arr.findIndex((x) => x.id === t.id) === idx &&
                        (`${t.title} ${t.artist} ${t.album || ''}`.toLowerCase().includes(q))
                    )
                    : [];
                  const combinedSongs = q
                    ? [
                      ...searchResults,
                      ...localMatches.filter((m) => !searchResults.some((s) => s.id === m.id)),
                    ]
                    : [];
                  const matchingAlbums = q
                    ? TIDEWAVE_ALBUMS.filter((a) =>
                      `${a.title} ${a.artist || ''} ${a.description || ''}`.toLowerCase().includes(q)
                    )
                    : [];
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                        <h2 className="section-title" style={{ margin: 0 }}>
                          {searchQuery ? `Results for “${searchQuery}”` : 'Search Anything'}
                        </h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Autoplay:</span>
                          <select
                            value={autoplayMode}
                            onChange={(e) => setAutoplayMode(e.target.value)}
                            style={{
                              background: 'rgba(255,255,255,0.08)',
                              color: '#fff',
                              border: '1px solid rgba(220,180,232,0.28)',
                              borderRadius: 99,
                              padding: '5px 12px',
                              fontSize: 12,
                              outline: 'none',
                            }}
                          >
                            {AUTOPLAY_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id} style={{ background: '#11121f', color: '#fff' }}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {!q ? (
                        <div>
                          <div style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 14 }}>
                            Search by song, artist, album, mood, genre, language, era, or natural request:
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {[
                              'Morning',
                              'Romantic Hindi songs',
                              'Soft piano',
                              'Arijit Singh',
                              '90s music',
                              'Relaxing night music',
                              'Workout bass songs',
                            ].map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '8px 14px', fontSize: 13 }}
                                onClick={() => setSearchQuery(prompt)}
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : combinedSongs.length === 0 && matchingAlbums.length === 0 && searchLoading ? (
                        <div style={{ color: 'var(--text-muted)', padding: 20 }}>Searching all music catalogs...</div>
                      ) : combinedSongs.length === 0 && matchingAlbums.length === 0 ? (
                        <div style={{ color: 'var(--text-muted)', padding: 20 }}>
                          No results found for “{searchQuery}”.
                        </div>
                      ) : (
                        <>
                          {combinedSongs.length > 0 && (
                            <div style={{ marginBottom: 24 }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                Songs ({combinedSongs.length})
                              </div>
                              {renderTrackTable(combinedSongs, null, searchQuery)}
                            </div>
                          )}
                          {matchingAlbums.length > 0 && (
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                Albums ({matchingAlbums.length})
                              </div>
                              <div className="track-grid">
                                {matchingAlbums.map((alb) => (
                                  <div
                                    key={alb.id}
                                    className="music-card matrix-card-bg"
                                    onClick={() => playTidewaveAlbum(alb, 0)}
                                  >
                                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
                                      {highlightMatch(alb.title, searchQuery)}
                                    </div>
                                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
                                      {highlightMatch(alb.artist || 'RaeFlow', searchQuery)} • {alb.tracks.length} songs
                                    </div>
                                    <button
                                      type="button"
                                      className="btn-primary"
                                      style={{ minHeight: 44, padding: '8px 16px', fontSize: 13 }}
                                    >
                                      <Play size={14} fill="#090812" /> Play album
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  );
                })()}

                {view === 'liked' && (
                  <>
                    <div className="section-header" style={{ marginTop: 0 }}>
                      <h2 className="section-title">Liked Songs ({likedTracks.length})</h2>
                      {likedTracks.length > 0 && (
                        <button className="btn-primary" onClick={() => playTrackFromList(likedTracks[0], likedTracks)}>
                          <Play size={15} fill="#090812" /> Play All
                        </button>
                      )}
                    </div>
                    {likedTracks.length === 0 ? (
                      <div style={{ color: 'rgba(255,255,255,0.6)' }}>
                        Tap the heart icon on any track to save it here.
                      </div>
                    ) : (
                      renderTrackTable(likedTracks)
                    )}
                  </>
                )}

                {view === 'recent' && (
                  <>
                    <h2 className="section-title" style={{ marginBottom: 14 }}>
                      Recently Played
                    </h2>
                    {recentTracks.length === 0 ? (
                      <div style={{ color: 'rgba(255,255,255,0.6)' }}>
                        Your recently played tracks will appear here.
                      </div>
                    ) : (
                      renderTrackTable(recentTracks)
                    )}
                  </>
                )}

                {view === 'downloaded' && (
                  <>
                    <div className="section-header" style={{ marginTop: 0 }}>
                      <h2 className="section-title">Downloaded Music ({downloadedTracks.length})</h2>
                      {downloadedTracks.length > 0 && (
                        <button className="btn-primary" onClick={() => playTrackFromList(downloadedTracks[0], downloadedTracks)}>
                          <Play size={15} fill="#090812" /> Play All
                        </button>
                      )}
                    </div>
                    {downloadedTracks.length === 0 ? (
                      <div style={{ color: 'rgba(255,255,255,0.6)' }}>
                        Tap the Download icon on any song to save it to your device and offline library.
                      </div>
                    ) : (
                      renderTrackTable(downloadedTracks)
                    )}
                  </>
                )}

                {view === 'library' && (
                  <>
                    <div className="section-header" style={{ marginTop: 0 }}>
                      <h2 className="section-title">Your Music Library</h2>
                      <button
                        className="btn-secondary"
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={14} /> Device Files
                      </button>
                      <button
                        className="btn-primary"
                        style={{ padding: '7px 14px', fontSize: 12 }}
                        onClick={() => setShowNewListInput((s) => !s)}
                      >
                        <Plus size={14} /> New List
                      </button>
                    </div>

                    {showNewListInput && (
                      <form onSubmit={createPlaylist} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                        <input
                          autoFocus
                          value={newListName}
                          onChange={(e) => setNewListName(e.target.value)}
                          placeholder="Playlist name..."
                          style={{
                            flex: 1,
                            background: 'rgba(255,255,255,0.08)',
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: 12,
                            padding: '9px 12px',
                            color: '#fff',
                            fontSize: 13.5,
                            outline: 'none',
                          }}
                        />
                        <button type="submit" className="btn-primary" style={{ padding: '8px 16px', fontSize: 13 }}>
                          Create
                        </button>
                      </form>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
                      <button
                        className="track-card"
                        style={{ textAlign: 'left', padding: 14 }}
                        onClick={() => setView('liked')}
                      >
                        <Heart size={20} color="#f472b6" fill="#f472b6" />
                        <div className="track-title" style={{ marginTop: 8 }}>Liked Songs</div>
                        <div className="track-artist">{likedTracks.length} tracks</div>
                      </button>
                      <button
                        className="track-card"
                        style={{ textAlign: 'left', padding: 14 }}
                        onClick={() => setView('recent')}
                      >
                        <Clock size={20} color="#34d399" />
                        <div className="track-title" style={{ marginTop: 8 }}>Recently Played</div>
                        <div className="track-artist">{recentTracks.length} tracks</div>
                      </button>
                      <button
                        className="track-card"
                        style={{ textAlign: 'left', padding: 14 }}
                        onClick={() => setView('downloaded')}
                      >
                        <Download size={20} color="#60a5fa" />
                        <div className="track-title" style={{ marginTop: 8 }}>Downloaded</div>
                        <div className="track-artist">{downloadedTracks.length} tracks</div>
                      </button>
                    </div>

                    <div className="section-header">
                      <h3 className="section-title" style={{ fontSize: 17 }}>My Lists</h3>
                    </div>
                    <div className="track-list" style={{ marginBottom: 20 }}>
                      {deviceTracks.length > 0 && (
                      <div style={{ marginBottom: 22 }}>
                        <div className="section-header" style={{ marginTop: 0 }}>
                          <h3 className="section-title" style={{ fontSize: 17 }}>
                            Device Files ({deviceTracks.length})
                          </h3>
                          <button
                            className="btn-primary"
                            style={{ padding: '6px 14px', fontSize: 12 }}
                            onClick={() => playTrackFromList(deviceTracks[0], deviceTracks)}
                          >
                            <Play size={14} fill="#090812" /> Play All
                          </button>
                        </div>
                        {renderTrackTable(deviceTracks)}
                      </div>
                    )}

                    {playlists.map((pl) => (
                        <div
                          key={pl.id}
                          className="track-row"
                          style={{ gridTemplateColumns: '42px 1fr auto' }}
                          onClick={() => {
                            setActivePlaylistId(pl.id);
                            setView('playlist');
                          }}
                        >
                          <div
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 10,
                              background: 'var(--gradient-violet)',
                              display: 'grid',
                              placeItems: 'center',
                            }}
                          >
                            <ListMusic size={18} color="#fff" />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="track-title">{pl.name}</div>
                            <div className="track-artist">{pl.tracks.length} songs</div>
                          </div>
                          <button
                            className="icon-btn"
                            onClick={(e) => deletePlaylist(pl.id, e)}
                            title="Delete list"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                    </div>

                    {masterTracks.length > 0 && (
                      <>
                        <div className="section-header">
                          <h3 className="section-title" style={{ fontSize: 17 }}>Hi-Res Master Vault ({masterTracks.length})</h3>
                        </div>
                        {renderTrackTable(masterTracks)}
                      </>
                    )}

                    {followedArtists.length > 0 && (
                      <>
                        <div className="section-header">
                          <h3 className="section-title" style={{ fontSize: 17 }}>Followed Artists ({followedArtists.length})</h3>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                          {followedArtists.map((artist) => (
                            <button
                              key={artist}
                              className="genre-pill"
                              onClick={() => {
                                setSearchQuery(artist);
                                setView('search');
                              }}
                            >
                              {artist}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {/* Listening Insights / Mucify Wrapped */}
                    <div
                      style={{
                        marginTop: 14,
                        padding: 16,
                        borderRadius: 16,
                        background: 'var(--gradient-violet)',
                        border: '1px solid rgba(255,255,255,0.16)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
                        <BarChart3 size={16} color="#fcd34d" /> Listening Insights
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 12.5 }}>
                        <div>
                          <div style={{ color: 'rgba(255,255,255,0.65)' }}>Tracks Played</div>
                          <div style={{ fontWeight: 800, fontSize: 18 }}>{stats.playsCount || 0}</div>
                        </div>
                        <div>
                          <div style={{ color: 'rgba(255,255,255,0.65)' }}>Top Artist</div>
                          <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {Object.entries(stats.artistCounts || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: 'rgba(255,255,255,0.65)' }}>Top Song</div>
                          <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {Object.entries(stats.songCounts || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {view === 'profile' && (
                  <>
                    <h2 className="section-title" style={{ marginBottom: 16 }}>
                      Settings & Profile
                    </h2>

                    {/* Audio, Playback & Background Settings */}
                    <div
                      style={{
                        padding: 18,
                        borderRadius: 18,
                        background: 'var(--glass-bg)',
                        border: '1px solid var(--glass-border)',
                        marginBottom: 16,
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>
                        Audio & Playback
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                        <button
                          type="button"
                          className="sheet-item"
                          onClick={() => setShowQualitySheet(true)}
                        >
                          <span>Audio Quality</span>
                          <span style={{ fontSize: 12.5, color: '#e8c78a' }}>
                            {streamQuality === 'data_saver'
                              ? 'Data saver'
                              : streamQuality === 'lossless'
                                ? 'Lossless'
                                : streamQuality === 'hires'
                                  ? 'Hi-Res Lossless'
                                  : 'High'}
                            {currentTrack?.isHiRes ? ' • Playing Hi-Res' : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="sheet-item"
                          onClick={() => setShowHiFiDrawer(true)}
                        >
                          <span>Equalizer & Hi-Res DSP</span>
                          <Sliders size={15} />
                        </button>
                        <button
                          type="button"
                          className="sheet-item"
                          onClick={() => setFullOnly((v) => !v)}
                        >
                          <span>Full Songs Only</span>
                          <span style={{ fontSize: 12.5, color: fullOnly ? '#dcb4e8' : 'var(--text-muted)' }}>
                            {fullOnly ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="sheet-item"
                          onClick={() => fetchLatest(true)}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <span className="pulse-dot" />
                            Live Catalog Sync
                          </span>
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                            {syncing ? 'Syncing...' : 'Refresh now'}
                          </span>
                        </button>
                      </div>

                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                        Background
                      </div>
                      <div className="no-scrollbar" style={{ marginBottom: 0 }}>
                        <button
                          className={`filter-pill ${activeScene === 'auto' ? 'active' : ''}`}
                          style={{ padding: '7px 14px', fontSize: 12 }}
                          onClick={() => setActiveScene('auto')}
                        >
                          Auto ({PHOTO_BACKGROUNDS.length} Photos)
                        </button>
                        {SCENES.map((sc) => (
                          <button
                            key={sc.id}
                            className={`filter-pill ${activeScene === sc.id ? 'active' : ''}`}
                            style={{ padding: '7px 14px', fontSize: 12 }}
                            onClick={() => setActiveScene(sc.id)}
                            title={sc.for}
                          >
                            {sc.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: 18,
                        borderRadius: 18,
                        background: 'var(--glass-bg)',
                        border: '1px solid var(--glass-border)',
                        marginBottom: 16,
                      }}
                    >
                      <label style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>
                        Display Name
                      </label>
                      <input
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        style={{
                          width: '100%',
                          background: 'rgba(255,255,255,0.08)',
                          border: '1px solid rgba(255,255,255,0.16)',
                          borderRadius: 10,
                          padding: '9px 12px',
                          color: '#fff',
                          marginBottom: 14,
                          outline: 'none',
                        }}
                      />
                      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 8 }}>
                        Taste Profile (Preferred Languages)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                        {['English', 'Hindi', 'Telugu', 'Punjabi', 'Tamil', 'K-Pop'].map((lang) => {
                          const active = tasteLanguages.includes(lang);
                          return (
                            <button
                              key={lang}
                              className={`filter-pill ${active ? 'active' : ''}`}
                              style={{ padding: '5px 12px', fontSize: 12 }}
                              onClick={() =>
                                setTasteLanguages((prev) =>
                                  prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
                                )
                              }
                            >
                              {lang}
                            </button>
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                        {authSession?.user ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
                            <span style={{ fontSize: 12.5, color: '#6ee7b7', fontWeight: 600 }}>
                              Signed in as {authSession.user.email} {cloudSyncStatus ? `• ${cloudSyncStatus}` : ''}
                            </span>
                            <button className="btn-secondary" onClick={handleSignOut}>
                              Log out
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button className="btn-secondary" onClick={() => setView('login')}>
                              <User size={15} /> Log In (Email OTP)
                            </button>
                            <button className="btn-primary" onClick={() => setView('signup')}>
                              <User size={15} /> Sign Up
                            </button>
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                        <button className="btn-secondary" onClick={() => setShowHiFiDrawer(true)}>
                          <Sliders size={15} /> Open Hi-Res Audio & EQ
                        </button>
                        <button className="btn-secondary" onClick={() => setAutoSync((v) => !v)}>
                          Auto-Sync: {autoSync ? 'ON' : 'OFF'}
                        </button>
                        <button
                          className="btn-secondary"
                          onClick={() =>
                            setSleepMinutesLeft((m) => (m === 0 ? 15 : m <= 15 ? 30 : m <= 30 ? 60 : 0))
                          }
                        >
                          Sleep Timer: {sleepMinutesLeft ? `${sleepMinutesLeft}m` : 'Off'}
                        </button>
                        <button
                          className="btn-secondary"
                          onClick={() =>
                            setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : r === 1.5 ? 0.75 : 1))
                          }
                        >
                          Speed: {playbackRate}x
                        </button>
                        {authSession?.user && (
                          <button className="btn-secondary" onClick={loadCloudState}>
                            <RefreshCw size={14} /> Sync Account Now
                          </button>
                        )}
                        {installPrompt && (
                          <button className="btn-primary" onClick={handleInstallApp}>
                            <Download size={15} /> Install RaeFlow App
                          </button>
                        )}
                      </div>

                      {/* Connected Devices */}
                      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                          Devices on Your Account
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div className="sheet-item" style={{ cursor: 'default' }}>
                            <span>This Device ({isMobileBrowser ? 'Mobile' : 'Desktop'})</span>
                            <span style={{ fontSize: 12, color: '#6ee7b7' }}>
                              {currentTrack ? `Playing: ${cleanTrackTitle(currentTrack.title, currentTrack.artist)}` : 'Active'}
                            </span>
                          </div>
                          {remotePlayback?.currentTrack && (
                            <div className="sheet-item">
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{remotePlayback.deviceLabel || 'Other Device'}</div>
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {cleanTrackTitle(remotePlayback.currentTrack.title, remotePlayback.currentTrack.artist)}
                                </div>
                              </div>
                              <button type="button" className="btn-primary" style={{ minHeight: 36, padding: '6px 14px', fontSize: 12 }} onClick={handleContinueRemotePlayback}>
                                Play Here
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Custom Music Source Plugins (Spotube-Compatible) */}
                      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                          Music Source Plugins (Custom Catalogs)
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const url = pluginUrlInput.trim();
                            if (!url) return;
                            setCustomPlugins((prev) => [
                              ...prev,
                              {
                                id: `plg-${Date.now()}`,
                                name: pluginNameInput.trim() || 'Custom Source',
                                url,
                                enabled: true,
                              },
                            ]);
                            setPluginNameInput('');
                            setPluginUrlInput('');
                          }}
                          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}
                        >
                          <input
                            value={pluginNameInput}
                            onChange={(e) => setPluginNameInput(e.target.value)}
                            placeholder="Plugin name"
                            style={{
                              flex: '1 1 120px',
                              minHeight: 40,
                              background: 'rgba(255,255,255,0.08)',
                              border: '1px solid rgba(255,255,255,0.14)',
                              borderRadius: 10,
                              padding: '0 10px',
                              color: '#fff',
                              fontSize: 12.5,
                            }}
                          />
                          <input
                            value={pluginUrlInput}
                            onChange={(e) => setPluginUrlInput(e.target.value)}
                            placeholder="https://api.example.com/search?q={query}"
                            style={{
                              flex: '2 1 200px',
                              minHeight: 40,
                              background: 'rgba(255,255,255,0.08)',
                              border: '1px solid rgba(255,255,255,0.14)',
                              borderRadius: 10,
                              padding: '0 10px',
                              color: '#fff',
                              fontSize: 12.5,
                            }}
                          />
                          <button type="submit" className="btn-primary" style={{ minHeight: 40, padding: '0 14px', fontSize: 12 }}>
                            Add Plugin
                          </button>
                        </form>
                        {customPlugins.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {customPlugins.map((pl) => (
                              <div key={pl.id} className="sheet-item" style={{ cursor: 'default' }}>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 700 }}>{pl.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {pl.url}
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                                    onClick={() =>
                                      setCustomPlugins((prev) =>
                                        prev.map((x) => (x.id === pl.id ? { ...x, enabled: !x.enabled } : x))
                                      )
                                    }
                                  >
                                    {pl.enabled ? 'ON' : 'OFF'}
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    onClick={() => setCustomPlugins((prev) => prev.filter((x) => x.id !== pl.id))}
                                  >
                                    <Trash2 size={14} color="#fca5a5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {!installPrompt && (
                        <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(255,255,255,0.65)', lineHeight: 1.55 }}>
                          <b>Install RaeFlow App:</b><br />
                          • <b>iOS (iPhone/iPad):</b> Safari → Share → <b>Add to Home Screen</b><br />
                          • <b>Android:</b> Chrome ⋮ → <b>Install app</b><br />
                          • <b>Windows / Linux / Mac:</b> Chrome or Edge → click the <b>Install</b> icon in the address bar (or Safari on Mac → File → <b>Add to Dock</b>)
                        </div>
                      )}
                    </div>
                  </>
                )}

                {view === 'login' && (
                  <AuthPage
                    mode="login"
                    onSwitchMode={(m) => setView(m)}
                    onBack={() => setView('home')}
                    onAuthSuccess={loadCloudState}
                  />
                )}

                {view === 'signup' && (
                  <AuthPage
                    mode="signup"
                    onSwitchMode={(m) => setView(m)}
                    onBack={() => setView('home')}
                    onAuthSuccess={loadCloudState}
                  />
                )}

                {view === 'artist' && selectedArtist.name && (
                  <>
                    <div
                      style={{
                        position: 'relative',
                        padding: '24px 20px',
                        borderRadius: 22,
                        background: 'var(--gradient-violet)',
                        border: '1px solid var(--glass-border)',
                        marginBottom: 18,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 18,
                        flexWrap: 'wrap',
                      }}
                    >
                      <TrackCover src={selectedArtist.cover} alt={selectedArtist.name} size={88} radius={999} />
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#dcb4e8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
                          Artist Profile
                        </div>
                        <h2 style={{ margin: '0 0 10px', fontSize: 28, fontWeight: 800 }}>
                          {selectedArtist.name}
                        </h2>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {selectedArtist.tracks.length > 0 && (
                            <>
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() => playTrackFromList(selectedArtist.tracks[0], selectedArtist.tracks)}
                              >
                                <Play size={15} fill="#06070f" /> Play
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  setShuffle(true);
                                  const idx = Math.floor(Math.random() * selectedArtist.tracks.length);
                                  playTrackFromList(selectedArtist.tracks[idx], selectedArtist.tracks);
                                }}
                              >
                                <Shuffle size={15} /> Shuffle
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className={`follow-pill ${followedSet.has(selectedArtist.name) ? 'following' : ''}`}
                            onClick={(e) => toggleFollowArtist(selectedArtist.name, e)}
                          >
                            {followedSet.has(selectedArtist.name) ? 'Following' : 'Follow'}
                          </button>
                        </div>
                      </div>
                    </div>
                    <h3 className="section-title" style={{ marginBottom: 12 }}>
                      Popular Songs ({selectedArtist.tracks.length})
                    </h3>
                    {selectedArtist.loading ? (
                      <div className="skeleton" style={{ height: 120 }} />
                    ) : selectedArtist.tracks.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)' }}>No tracks found for {selectedArtist.name}.</div>
                    ) : (
                      renderTrackTable(selectedArtist.tracks)
                    )}
                  </>
                )}

                {view === 'playlist' && activePlaylist && (
                  <>
                    <div className="section-header" style={{ marginTop: 0 }}>
                      <div>
                        <span className="hifi-pill">MY LIST</span>
                        <h2 className="section-title" style={{ fontSize: 26, marginTop: 8 }}>
                          {activePlaylist.name}
                        </h2>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button className="glass-circle-btn" style={{ width: 34, height: 34 }} onClick={() => renamePlaylist(activePlaylist)} title="Rename list">
                          <Edit3 size={15} />
                        </button>
                        <button className="glass-circle-btn" style={{ width: 34, height: 34 }} onClick={() => duplicatePlaylist(activePlaylist)} title="Duplicate list">
                          <Copy size={15} />
                        </button>
                        <button className="glass-circle-btn" style={{ width: 34, height: 34 }} onClick={() => sharePlaylist(activePlaylist)} title="Share list">
                          <Share2 size={15} />
                        </button>
                        {activePlaylist.tracks.length > 0 && (
                          <button
                            className="btn-primary"
                            onClick={() => playTrackFromList(activePlaylist.tracks[0], activePlaylist.tracks)}
                          >
                            <Play size={15} fill="#090812" /> Play List
                          </button>
                        )}
                      </div>
                    </div>
                    {shareToast && (
                      <div style={{ marginBottom: 12, fontSize: 12.5, color: '#6ee7b7', fontWeight: 600 }}>
                        {shareToast}
                      </div>
                    )}
                    <input
                      value={activePlaylist.note || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlaylists((prev) =>
                          prev.map((p) => (p.id === activePlaylist.id ? { ...p, note: val } : p))
                        );
                      }}
                      placeholder="Add a playlist note or story..."
                      style={{
                        width: '100%',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: 12,
                        padding: '8px 14px',
                        color: 'rgba(255,255,255,0.85)',
                        fontSize: 13,
                        marginBottom: 16,
                        outline: 'none',
                      }}
                    />
                    {shareToast && (
                      <div style={{ marginBottom: 12, fontSize: 12.5, color: '#6ee7b7', fontWeight: 600 }}>
                        {shareToast}
                      </div>
                    )}
                    <input
                      value={activePlaylist.note || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlaylists((prev) =>
                          prev.map((p) => (p.id === activePlaylist.id ? { ...p, note: val } : p))
                        );
                      }}
                      placeholder="Add a playlist note or story..."
                      style={{
                        width: '100%',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: 12,
                        padding: '8px 14px',
                        color: 'rgba(255,255,255,0.85)',
                        fontSize: 13,
                        marginBottom: 16,
                        outline: 'none',
                      }}
                    />
                    {activePlaylist.tracks.length === 0 ? (
                      <div style={{ color: 'rgba(255,255,255,0.6)' }}>
                        This list is empty. Click <ListPlus size={14} style={{ verticalAlign: 'middle' }} /> on any song to
                        add it here.
                      </div>
                    ) : (
                      renderTrackTable(activePlaylist.tracks, activePlaylist.id)
                    )}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Hi-Fi EQ Drawer */}
          <HiFiDrawer
            open={showHiFiDrawer}
            onClose={() => setShowHiFiDrawer(false)}
            hifiEnabled={hifiEnabled}
            onToggleHiFi={handleToggleHiFi}
            eqGains={eqGains}
            activePreset={activePreset}
            onSelectPreset={handleSelectPreset}
            onChangeBand={handleChangeBand}
            isPlaying={isPlaying}
            currentTrack={currentTrack}
            streamQuality={streamQuality}
            onChangeQuality={setStreamQuality}
            crossfadeSec={crossfadeSec}
            onChangeCrossfade={setCrossfadeSec}
          />

          {/* Lyrics Drawer */}
          <LyricsDrawer
            open={showLyricsDrawer}
            onClose={() => setShowLyricsDrawer(false)}
            track={currentTrack}
            currentTime={currentTime}
            duration={duration}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            onSeek={(t) => {
              if (audioRef.current) audioRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            fallbackCover={FALLBACK_COVER}
          />

          {/* Profile & Audio Settings Modal */}
          {showProfileModal && (
            <div
              onClick={() => setShowProfileModal(false)}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.68)',
                backdropFilter: 'blur(8px)',
                zIndex: 55,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: 340,
                  background: 'rgba(22, 19, 36, 0.96)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  borderRadius: 18,
                  padding: 22,
                }}
              >
                <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Profile & Preferences</h3>
                <label style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>
                  Display Name
                </label>
                <input
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: 10,
                    padding: '8px 12px',
                    color: '#fff',
                    marginBottom: 14,
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span style={{ fontSize: 13 }}>Hi-Res DSP Engine</span>
                  <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={handleToggleHiFi}>
                    {hifiEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <span style={{ fontSize: 13 }}>Auto-Sync Latest (60s)</span>
                  <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setAutoSync((v) => !v)}>
                    {autoSync ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 8 }}>
                    Taste Profile (Preferred Languages)
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {['English', 'Hindi', 'Telugu', 'Punjabi', 'Tamil', 'K-Pop'].map((lang) => {
                      const active = tasteLanguages.includes(lang);
                      return (
                        <button
                          key={lang}
                          className={`filter-pill ${active ? 'active' : ''}`}
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          onClick={() =>
                            setTasteLanguages((prev) =>
                              prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
                            )
                          }
                        >
                          {lang}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  {authSession?.user ? (
                    <button className="btn-secondary" style={{ width: '100%', justifyContent: 'space-between' }} onClick={handleSignOut}>
                      <span style={{ fontSize: 12 }}>{authSession.user.email}</span>
                      <span style={{ fontSize: 11, color: '#f472b6' }}>Sign Out</span>
                    </button>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: '100%' }}>
                      <button
                        className="btn-secondary"
                        style={{ justifyContent: 'center' }}
                        onClick={() => {
                          setShowProfileModal(false);
                          setView('login');
                        }}
                      >
                        Log In
                      </button>
                      <button
                        className="btn-primary"
                        style={{ justifyContent: 'center' }}
                        onClick={() => {
                          setShowProfileModal(false);
                          setView('signup');
                        }}
                      >
                        Sign Up
                      </button>
                    </div>
                  )}
                </div>
                <button className="btn-secondary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setShowProfileModal(false)}>
                  Done
                </button>
              </div>
            </div>
          )}

          {/* Add Menu Bottom Sheet */}
          {addMenuTrack && (
            <div className="bottom-sheet-backdrop" onClick={() => setAddMenuTrack(null)}>
              <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-handle" />
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 15.5, fontWeight: 700, color: '#f5f3f8' }}>{addMenuTrack.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{addMenuTrack.artist}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  <button type="button" className="sheet-item" onClick={() => handlePlayNext(addMenuTrack)}>
                    <span>Play next</span>
                    <span style={{ fontSize: 12, color: '#dcb4e8' }}>Up next</span>
                  </button>
                  <button type="button" className="sheet-item" onClick={() => handleAddToQueue(addMenuTrack)}>
                    <span>Add to queue</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{queue.length} in queue</span>
                  </button>
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  Add to playlist
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      className="sheet-item"
                      onClick={() => addTrackToPlaylist(pl.id, addMenuTrack)}
                    >
                      <span>{pl.name}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {pl.tracks.length} tracks
                      </span>
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = newSheetPlaylistName.trim();
                    if (!name) return;
                    const created = { id: `pl-${Date.now()}`, name, tracks: [addMenuTrack] };
                    setPlaylists((prev) => [created, ...prev]);
                    setNewSheetPlaylistName('');
                    setAddMenuTrack(null);
                  }}
                  style={{ display: 'flex', gap: 8 }}
                >
                  <input
                    type="text"
                    value={newSheetPlaylistName}
                    onChange={(e) => setNewSheetPlaylistName(e.target.value)}
                    placeholder="New playlist name..."
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 12,
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#f5f3f8',
                      padding: '0 12px',
                      fontFamily: 'inherit',
                      fontSize: 13.5,
                    }}
                  />
                  <button type="submit" className="btn-primary" style={{ minHeight: 44, padding: '0 16px' }}>
                    Create
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Audio Quality Bottom Sheet */}
          {showQualitySheet && (
            <div className="bottom-sheet-backdrop" onClick={() => setShowQualitySheet(false)}>
              <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-handle" />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Audio Quality</h4>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#e8c78a' }}>
                    {currentTrack?.isHiRes ? 'Hi-Res Source' : currentTrack?.isLossless ? 'Lossless Source' : '320k AAC / Stream'}
                  </span>
                </div>
                <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Choose your target playback quality. Actual resolution depends on the source stream.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  {[
                    { id: 'data_saver', label: 'Data saver', detail: '96 kbps • Low bandwidth' },
                    { id: 'high', label: 'High', detail: '320 kbps AAC • Balanced' },
                    { id: 'lossless', label: 'Lossless', detail: '16-bit / 44.1 kHz CD quality' },
                    { id: 'hires', label: 'Hi-Res Lossless', detail: '24-bit / up to 192 kHz FLAC' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`sheet-item ${streamQuality === opt.id ? 'active' : ''}`}
                      onClick={() => {
                        setStreamQuality(opt.id);
                        setShowQualitySheet(false);
                      }}
                    >
                      <span>{opt.label}</span>
                      <span style={{ fontSize: 12, color: opt.id === 'hires' ? '#e8c78a' : 'var(--text-muted)' }}>
                        {opt.detail}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sheet-item"
                  onClick={() => {
                    setShowQualitySheet(false);
                    setShowHiFiDrawer(true);
                  }}
                >
                  <span>Open 10-Band EQ & Signal Path</span>
                  <Sliders size={15} />
                </button>
              </div>
            </div>
          )}
        </main>

        {/* COLLAPSIBLE QUEUE & RECOMMENDATIONS PANEL (Desktop >= 1280px) */}
        {showDesktopQueue && (
          <QueuePanel
            queue={queue}
            queueIndex={queueIndex}
            currentTrack={currentTrack}
            recommendedTracks={
              smartRecommendations.length
                ? smartRecommendations
                : latestData.fullTracks.length
                  ? latestData.fullTracks
                  : latestData.chartTracks
            }
            recentTracks={recentTracks}
            autoplayMode={autoplayMode}
            onChangeAutoplayMode={setAutoplayMode}
            onSelectQueueIndex={(idx) => setQueueIndex(idx)}
            onRemoveFromQueue={(idx) => setQueue((prev) => prev.filter((_, i) => i !== idx))}
            onPlayRecommended={playTrackFromList}
            onSaveQueueAsPlaylist={saveQueueAsPlaylist}
            onClearQueue={clearQueue}
            onCollapse={() => setShowDesktopQueue(false)}
            fallbackCover={FALLBACK_COVER}
          />
        )}

        {/* MOBILE MINI-PLAYER (Swipe up to expand Full Player) */}
        {currentTrack && (
          <motion.div
            className="mobile-mini-player"
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.35, bottom: 0 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y < -35 || info.velocity.y < -250) {
                setImmersiveMode(true);
              }
            }}
            onClick={() => setImmersiveMode(true)}
            style={{ position: 'relative', overflow: 'hidden' }}
          >
            <div
              style={{
                position: 'absolute',
                left: 0,
                bottom: 0,
                height: 2.5,
                width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%`,
                background: 'var(--gradient-aura)',
                transition: 'width 0.2s linear',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
              <TrackCover
                key={currentTrack.id}
                src={currentTrack.coverXl || currentTrack.cover}
                alt={currentTrack.title}
                size={42}
                radius={10}
              />
              <div style={{ minWidth: 0 }}>
                <div className="track-title" style={{ fontSize: 13.5 }}>
                  {cleanTrackTitle(currentTrack.title, currentTrack.artist)}
                </div>
                <div className="track-artist" style={{ fontSize: 11.5 }}>
                  {currentTrack.artist}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={(e) => e.stopPropagation()}>
              <button
                className="icon-btn"
                style={{ color: likedIds.has(currentTrack.id) ? '#f472b6' : undefined }}
                onClick={() => toggleLike(currentTrack)}
              >
                <Heart size={18} fill={likedIds.has(currentTrack.id) ? '#f472b6' : 'none'} />
              </button>
              <button className="play-main-btn" style={{ width: 36, height: 36 }} onClick={togglePlay}>
                {isPlaying ? <Pause size={16} fill="#090812" /> : <Play size={16} fill="#090812" />}
              </button>
              <button className="icon-btn" onClick={handleNext}>
                <SkipForward size={18} />
              </button>
            </div>
          </motion.div>
        )}

        {/* MOBILE BOTTOM NAVIGATION (Home, Discover, AI, Library, Profile) */}
        <nav className="mobile-nav">
          <button
            className={`mobile-nav-btn ${view === 'home' ? 'active' : ''}`}
            onClick={() => setView('home')}
          >
            <Home size={18} />
            <span>Home</span>
          </button>
          <button
            className={`mobile-nav-btn ${view === 'rooms' ? 'active' : ''}`}
            onClick={() => setView('rooms')}
          >
            <Radio size={18} />
            <span>Rooms</span>
          </button>
          <button
            className={`mobile-nav-btn ${view === 'mood' ? 'active' : ''}`}
            onClick={() => setView('mood')}
          >
            <Wand2 size={18} />
            <span>AI</span>
          </button>
          <button
            className={`mobile-nav-btn ${['library', 'liked', 'recent', 'playlist'].includes(view) ? 'active' : ''}`}
            onClick={() => setView('library')}
          >
            <ListMusic size={18} />
            <span>Library</span>
          </button>
          <button
            className={`mobile-nav-btn ${view === 'profile' ? 'active' : ''}`}
            onClick={() => setView('profile')}
          >
            <User size={18} />
            <span>Profile</span>
          </button>
        </nav>

        {/* PLAYER BAR (Desktop) */}
        <footer className="player-bar">
          <div className="player-left">
            {currentTrack ? (
              <>
                <TrackCover
                  key={currentTrack.id}
                  className="player-cover"
                  src={currentTrack.coverXl || currentTrack.cover}
                  alt={currentTrack.title}
                  size={52}
                  radius={12}
                />
                <div style={{ minWidth: 0 }}>
                  <div className="track-title" style={{ fontSize: 14 }}>
                    {cleanTrackTitle(currentTrack.title, currentTrack.artist)}
                  </div>
                  <div
                    className="track-artist"
                    style={{ fontSize: 12, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.25)' }}
                    onClick={() => openArtistProfile(currentTrack.artist, currentTrack.coverXl || currentTrack.cover)}
                    title="View Artist Profile"
                  >
                    {currentTrack.artist}
                  </div>
                  <span className="hifi-pill" style={{ marginTop: 3, display: 'inline-block' }}>
                    {hifiEnabled ? currentTrack.qualityLabel || 'HI-FI' : 'STANDARD'}
                  </span>
                </div>
                <button
                  className="icon-btn"
                  style={{ color: likedIds.has(currentTrack.id) ? '#f472b6' : undefined }}
                  onClick={() => toggleLike(currentTrack)}
                >
                  <Heart size={18} fill={likedIds.has(currentTrack.id) ? '#f472b6' : 'none'} />
                </button>
              </>
            ) : (
              <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: 13 }}>
                Select any song to start Hi-Fi playback
              </div>
            )}
          </div>

          <div className="player-center">
            <div className="player-buttons">
              <button
                className={`icon-btn ${shuffle ? 'active' : ''}`}
                onClick={() => setShuffle((s) => !s)}
                title="Shuffle"
              >
                <Shuffle size={16} />
              </button>
              <button className="icon-btn" onClick={handlePrev} title="Previous">
                <SkipBack size={19} />
              </button>
              <button className="play-main-btn" onClick={togglePlay} title="Play / Pause">
                {isPlaying ? <Pause size={18} fill="#090812" /> : <Play size={18} fill="#090812" />}
              </button>
              <button className="icon-btn" onClick={handleNext} title="Next">
                <SkipForward size={19} />
              </button>
              <button
                className={`icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
                onClick={() =>
                  setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                }
                title={`Repeat: ${repeatMode}`}
              >
                <Repeat size={16} />
                {repeatMode === 'one' && (
                  <span style={{ fontSize: 9, marginLeft: 1, fontWeight: 800 }}>1</span>
                )}
              </button>
            </div>
            <div className="progress-row">
              <span>{formatTime(currentTime)}</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={(e) => {
                  const t = parseFloat(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
              />
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="player-right">
            <button
              className={`icon-btn ${(showQueueSheet || showDesktopQueue) ? 'active' : ''}`}
              onClick={() => {
                if (window.innerWidth >= 1280) {
                  setShowDesktopQueue((s) => !s);
                } else {
                  setShowQueueSheet((s) => !s);
                }
              }}
              title="Queue & Autoplay"
            >
              <ListOrdered size={18} />
            </button>
            <button
              className={`icon-btn ${showLyricsDrawer ? 'active' : ''}`}
              onClick={() => {
                setShowLyricsDrawer((s) => !s);
                setShowHiFiDrawer(false);
              }}
              title="Live Lyrics"
            >
              <Mic2 size={18} />
            </button>
            <button
              className={`icon-btn ${showHiFiDrawer ? 'active' : ''}`}
              onClick={() => {
                setShowHiFiDrawer((s) => !s);
                setShowLyricsDrawer(false);
              }}
              title="Hi-Fi Equalizer & Visualizer"
            >
              <Sliders size={18} />
            </button>
            <button
              className="icon-btn"
              onClick={() => currentTrack && setImmersiveMode((s) => !s)}
              title="Immersive Now Playing"
            >
              <Maximize2 size={17} />
            </button>
            <button className="icon-btn" onClick={() => setMuted((m) => !m)} title="Mute">
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              type="range"
              className="range-slider"
              style={{ maxWidth: 92 }}
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(parseFloat(e.target.value));
              }}
            />
          </div>
        </footer>
        {/* Queue Bottom Sheet (Mobile & Compact Desktop) */}
        {showQueueSheet && (
          <div className="bottom-sheet-backdrop" onClick={() => setShowQueueSheet(false)}>
            <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Queue ({queue.length})</h4>
                <div style={{ display: 'flex', gap: 6 }}>
                  {queue.length > 0 && (
                    <>
                      <button type="button" className="btn-secondary" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={saveQueueAsPlaylist}>
                        Save as Playlist
                      </button>
                      <button type="button" className="btn-secondary" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={clearQueue}>
                        Clear
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.05)' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#dcb4e8' }}>Autoplay Mode</span>
                <select
                  value={autoplayMode}
                  onChange={(e) => setAutoplayMode(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fff',
                    border: '1px solid rgba(220,180,232,0.28)',
                    borderRadius: 8,
                    padding: '4px 8px',
                    fontSize: 12,
                    outline: 'none',
                  }}
                >
                  {AUTOPLAY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} style={{ background: '#11121f', color: '#fff' }}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {queue.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Your queue is empty.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {queue.slice(0, 20).map((t, idx) => (
                    <div
                      key={`${t.id}-${idx}`}
                      className={`sheet-item ${idx === queueIndex ? 'active' : ''}`}
                      onClick={() => {
                        setQueueIndex(idx);
                        userInitiatedPlayRef.current = true;
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {idx === queueIndex ? '▶ ' : ''}{cleanTrackTitle(t.title, t.artist)}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{t.artist}</div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQueue((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Immersive Full-Screen Music Player (rendered outside .main-view so backdrop-filter never clips fixed positioning) */}
        <FullPlayer
          open={immersiveMode}
          onClose={() => setImmersiveMode(false)}
          currentTrack={currentTrack}
          scene={resolvedScene}
          imageUrl={resolvedPhotoBg}
          bassRef={audioBandsRef}
          isPlaying={isPlaying}
          onTogglePlay={togglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          currentTime={currentTime}
          duration={duration}
          onSeek={(t) => {
            if (usingNativeExoPlayer) {
              nativeMedia.seekTo({ seconds: t }).catch(() => {});
            } else if (audioRef.current) {
              audioRef.current.currentTime = t;
            }
            setCurrentTime(t);
          }}
          shuffle={shuffle}
          onToggleShuffle={() => setShuffle((s) => !s)}
          repeatMode={repeatMode}
          onCycleRepeat={() => setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))}
          isLiked={currentTrack ? likedIds.has(currentTrack.id) : false}
          onToggleLike={toggleLike}
          onOpenAddMenu={(t) => setAddMenuTrack(t)}
          onOpenLyrics={() => setShowLyricsDrawer(true)}
          onOpenHiFi={() => setShowHiFiDrawer(true)}
          hifiEnabled={hifiEnabled}
          onToggleHiFi={handleToggleHiFi}
          volume={volume}
          muted={muted}
          onVolumeChange={(v) => {
            setMuted(false);
            setVolume(v);
          }}
          onToggleMute={() => setMuted((m) => !m)}
          audioRef={audioRef}
          fallbackCover={FALLBACK_COVER}
          sleepMinutesLeft={sleepMinutesLeft}
          onCycleSleepTimer={() =>
            setSleepMinutesLeft((m) => (m === 0 ? 15 : m <= 15 ? 30 : m <= 30 ? 60 : 0))
          }
          playbackRate={playbackRate}
          onCyclePlaybackRate={() =>
            setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : r === 1.5 ? 0.75 : 1))
          }
          onDownload={handleDownloadTrack}
          isDownloaded={currentTrack ? downloadedIds.has(currentTrack.id) : false}
          queue={queue}
          queueIndex={queueIndex}
          onSelectQueueIndex={(idx) => setQueueIndex(idx)}
          onRemoveFromQueue={(idx) => setQueue((prev) => prev.filter((_, i) => i !== idx))}
        />
      </div>
    );
  };

  useEffect(() => {
    localStorage.setItem('raeflow_auto_content_update', JSON.stringify(autoContentUpdate));
  }, [autoContentUpdate]);

  const viewHistoryRef = useRef(['home']);
  const lastTrackedViewRef = useRef('home');

  // Hide fixed mobile mini-player & bottom nav while soft keyboard is open so Search & forms stay unobstructed
  useEffect(() => {
    const updateKeyboardClass = () => {
      const el = document.activeElement;
      const isTextInput =
        el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') &&
        !['range', 'checkbox', 'radio', 'file', 'color'].includes(el.type);
      document.body.classList.toggle('keyboard-open', Boolean(isTextInput));
    };
    document.addEventListener('focusin', updateKeyboardClass);
    document.addEventListener('focusout', () => setTimeout(updateKeyboardClass, 80));
    return () => {
      document.removeEventListener('focusin', updateKeyboardClass);
      document.body.classList.remove('keyboard-open');
    };
  }, []);
  useEffect(() => {
    if (view && view !== lastTrackedViewRef.current) {
      viewHistoryRef.current = [...viewHistoryRef.current.slice(-15), view];
      lastTrackedViewRef.current = view;
    }
  }, [view]);

  // Native Android hardware Back button navigation (never exits to Chrome)
  useEffect(() => {
    if (!window.Capacitor?.isNativePlatform?.()) return;
    let listener;
    const setup = async () => {
      listener = await CapApp.addListener('backButton', () => {
        if (pendingUpdateInfo) return setPendingUpdateInfo(null);
        if (showQualitySheet) return setShowQualitySheet(false);
        if (showQueueSheet) return setShowQueueSheet(false);
        if (showHiFiDrawer) return setShowHiFiDrawer(false);
        if (showLyricsDrawer) return setShowLyricsDrawer(false);
        if (visualizerOnly) return setVisualizerOnly(false);
        if (immersiveMode) return setImmersiveMode(false);

        if (showLanding || !authSession?.user) {
          if (authScreen === 'signup') return setAuthScreen('login');
          if (['login', 'guest-room', 'downloads', 'taste'].includes(authScreen)) {
            return setAuthScreen('landing');
          }
          return CapApp.minimizeApp();
        }

        if (view !== 'home') {
          const hist = viewHistoryRef.current;
          if (hist.length > 1) {
            hist.pop();
            const prev = hist[hist.length - 1] || 'home';
            lastTrackedViewRef.current = prev;
            setView(prev);
          } else {
            setView('home');
          }
          return;
        }

        CapApp.minimizeApp();
      });
    };
    setup();
    return () => {
      listener?.remove?.();
    };
  }, [
    pendingUpdateInfo,
    showQualitySheet,
    showQueueSheet,
    showHiFiDrawer,
    showLyricsDrawer,
    visualizerOnly,
    immersiveMode,
    showLanding,
    authSession?.user,
    authScreen,
    view,
  ]);

  // Background check for automatic content updates & native app updates (never interrupts playback)
  useEffect(() => {
    const platform = window.Capacitor?.getPlatform?.() || 'web';
    const currentContentVersion = contentManifest?.version || '1.0.0';
    let cancelled = false;
    fetch(`/api/updates/check?platform=${encodeURIComponent(platform)}&appVersion=1.0.0&contentVersion=${encodeURIComponent(currentContentVersion)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (cancelled || !info) return;
        if (info.contentUpdateAvailable && autoContentUpdate && info.contentManifest) {
          setContentManifest(info.contentManifest);
          localStorage.setItem('raeflow_content_manifest', JSON.stringify(info.contentManifest));
          if (info.contentManifest.themeAccent) {
            document.documentElement.style.setProperty('--accent', info.contentManifest.themeAccent);
          }
        }
        if (info.appUpdateAvailable) {
          setPendingUpdateInfo(info);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [autoContentUpdate]);

  return (
    <>
      {audioElements}
      {renderScreen()}
      <UpdatePromptModal
        updateInfo={pendingUpdateInfo}
        autoContentUpdate={autoContentUpdate}
        onToggleAutoContentUpdate={() => setAutoContentUpdate((v) => !v)}
        onDismiss={() => setPendingUpdateInfo(null)}
        onUpdateNow={() => {
          const platform = window.Capacitor?.getPlatform?.() || 'web';
          if (platform === 'ios') {
            const iosUrl = pendingUpdateInfo?.iosDistribution?.url;
            if (iosUrl) window.open(iosUrl, '_blank', 'noopener,noreferrer');
            else setShareToast('iOS updates are delivered via TestFlight or the App Store.');
          } else if (pendingUpdateInfo?.androidApkUrl) {
            const base = window.__RAEFLOW_API_BASE__ || '';
            window.location.href = `${base}${pendingUpdateInfo.androidApkUrl}`;
          }
          setPendingUpdateInfo(null);
        }}
      />
    </>
  );
}
