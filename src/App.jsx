import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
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
} from 'lucide-react';
import { hifiEngine, EQ_PRESETS } from './audio/hifiEngine';
import { inspectLocalAudioFile } from './audio/headerParser';
import { authClient } from './auth/authClient';
import HiFiDrawer from './components/HiFiDrawer';
import LyricsDrawer from './components/LyricsDrawer';
import MoodAssistant from './components/MoodAssistant';
import QueuePanel from './components/QueuePanel';
import FullPlayer from './components/FullPlayer';
import AuthPage from './components/AuthPage';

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
  const [masterTracks, setMasterTracks] = useState([]);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [authSession, setAuthSession] = useState(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState('');
  const [remotePlayback, setRemotePlayback] = useState(null);
  const cloudLoadedRef = useRef(false);
  const deviceIdRef = useRef(
    (() => {
      const existing = loadStorage('raeflow_device_id', null);
      if (existing) return existing;
      const id = `dev-${Math.random().toString(36).slice(2, 10)}`;
      try {
        localStorage.setItem('raeflow_device_id', JSON.stringify(id));
      } catch {}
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

  // Personal Library ("My List" & Followed Artists)
  const [likedTracks, setLikedTracks] = useState(() => loadStorage('mucify_liked', []));
  const [recentTracks, setRecentTracks] = useState(() => loadStorage('mucify_recent', []));
  const [downloadedTracks, setDownloadedTracks] = useState(() => loadStorage('raeflow_downloads', []));
  const [playlists, setPlaylists] = useState(() => loadStorage('mucify_playlists', DEFAULT_LISTS));
  const [followedArtists, setFollowedArtists] = useState(() => loadStorage('mucify_artists', []));
  const [newListName, setNewListName] = useState('');
  const [showNewListInput, setShowNewListInput] = useState(false);
  const [addMenuTrack, setAddMenuTrack] = useState(null);

  // Audio Player State
  const audioRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  // Hi-Fi DSP & Drawers
  const [hifiEnabled, setHifiEnabled] = useState(true);
  const [activePreset, setActivePreset] = useState('Hi-Fi Studio');
  const [eqGains, setEqGains] = useState([...EQ_PRESETS['Hi-Fi Studio']]);
  const [showHiFiDrawer, setShowHiFiDrawer] = useState(false);
  const [showLyricsDrawer, setShowLyricsDrawer] = useState(false);
  const [immersiveMode, setImmersiveMode] = useState(false);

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
    setRemotePlayback(null);
    setCloudSyncStatus('');
  };

  // Sync current playback to Neon Postgres whenever track changes or every ~10s while playing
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
      } catch {}
    }, 800);
    return () => clearTimeout(timer);
  }, [authSession?.user?.id, currentTrack?.id, isPlaying, Math.floor(currentTime / 10)]);

  // Poll for playback from your other devices every 6 seconds when signed in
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
        const pb = state?.playback_state;
        if (pb?.currentTrack && pb.deviceId !== deviceIdRef.current) {
          setRemotePlayback(pb);
        }
        if (state?.display_name && state.display_name !== userName) {
          setUserName(state.display_name);
        }
      } catch {}
    }, 6000);
    return () => clearInterval(id);
  }, [authSession?.user?.id, getActiveToken, userName]);

  const handleContinueRemotePlayback = () => {
    if (!remotePlayback?.currentTrack) return;
    const targetQueue = Array.isArray(remotePlayback.queue) && remotePlayback.queue.length
      ? remotePlayback.queue
      : [remotePlayback.currentTrack];
    setQueue(targetQueue);
    setQueueIndex(Math.max(0, remotePlayback.queueIndex || 0));
    setTimeout(() => {
      if (audioRef.current && remotePlayback.currentTime) {
        audioRef.current.currentTime = remotePlayback.currentTime;
      }
    }, 450);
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
    const url = nextTrack.previewUrl.startsWith('blob:') || nextTrack.previewUrl.startsWith('/api/')
      ? nextTrack.previewUrl
      : `/api/music/stream-proxy?url=${encodeURIComponent(nextTrack.previewUrl)}`;
    preloadRef.current.src = url;
  }, [queue, queueIndex]);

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
    if (audioRef.current) {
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
        setSearchResults(data.tracks || []);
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

  // Audio playback setup
  const playTrackFromList = async (track, list) => {
    const targetList = list && list.length ? list : [track];
    const idx = targetList.findIndex((t) => t.id === track.id);
    setQueue(targetList);
    setQueueIndex(idx >= 0 ? idx : 0);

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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    // On mobile, keep native <audio> pipeline unhooked from AudioContext so the OS
    // does NOT suspend audio when the phone screen turns off!
    if (!isMobileBrowser) {
      hifiEngine.init(audio);
      hifiEngine.resume();
    }

    const srcUrl =
      currentTrack.previewUrl.startsWith('blob:') || currentTrack.previewUrl.startsWith('/api/')
        ? currentTrack.previewUrl
        : `/api/music/stream-proxy?url=${encodeURIComponent(currentTrack.previewUrl)}`;
    if (audio.src !== new URL(srcUrl, window.location.href).href) {
      audio.src = srcUrl;
    }
    audio.volume = muted ? 0 : volume;
    audio.playbackRate = playbackRate;
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [currentTrack?.id, isMobileBrowser]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!isMobileBrowser) {
      hifiEngine.init(audio);
      await hifiEngine.resume();
    }
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      await audio.play();
      setIsPlaying(true);
    }
  };

  const handleNext = useCallback(() => {
    if (!queue.length) return;
    if (repeatMode === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => { });
      return;
    }
    let nextIdx = -1;
    if (shuffle && queue.length > 1) {
      nextIdx = Math.floor(Math.random() * queue.length);
      if (nextIdx === queueIndex) nextIdx = (queueIndex + 1) % queue.length;
    } else if (queueIndex + 1 < queue.length) {
      nextIdx = queueIndex + 1;
    } else if (repeatMode === 'all') {
      nextIdx = 0;
    }

    if (nextIdx >= 0) {
      const nextTrack = queue[nextIdx];
      // Start next track immediately on the same audio element so mobile lock-screen session never drops
      if (audioRef.current && nextTrack?.previewUrl) {
        const nextUrl =
          nextTrack.previewUrl.startsWith('blob:') || nextTrack.previewUrl.startsWith('/api/')
            ? nextTrack.previewUrl
            : `/api/music/stream-proxy?url=${encodeURIComponent(nextTrack.previewUrl)}`;
        audioRef.current.src = nextUrl;
        audioRef.current.play().catch(() => { });
      }
      setQueueIndex(nextIdx);
    } else {
      setIsPlaying(false);
    }
  }, [queue, queueIndex, shuffle, repeatMode]);

  const handlePrev = () => {
    if (!queue.length) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    if (queueIndex > 0) setQueueIndex(queueIndex - 1);
    else if (repeatMode === 'all') setQueueIndex(queue.length - 1);
  };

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
      : track.previewUrl.startsWith('/api/')
        ? track.previewUrl
        : `/api/music/stream-proxy?url=${encodeURIComponent(track.previewUrl)}&download=1&filename=${encodeURIComponent(filename)}`;

    setDownloadedTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    if ('caches' in window && !track.previewUrl.startsWith('blob:')) {
      const cacheUrl = track.previewUrl.startsWith('/api/')
        ? track.previewUrl
        : `/api/music/stream-proxy?url=${encodeURIComponent(track.previewUrl)}`;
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

  const handleToggleHiFi = () => {
    const next = !hifiEnabled;
    setHifiEnabled(next);
    hifiEngine.setHiFiMode(next);
  };

  const handleSelectPreset = (name) => {
    setActivePreset(name);
    const presetGains = EQ_PRESETS[name] || EQ_PRESETS.Flat;
    setEqGains([...presetGains]);
    hifiEngine.applyPreset(presetGains);
  };

  const handleChangeBand = (idx, db) => {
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

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId);
  const heroTrack = latestData.fullTracks[0] || latestData.chartTracks[0] || latestData.latestHits[0];

  const renderTrackCards = (tracks, horizontalMobile = false) => (
    <div className={`card-grid ${horizontalMobile ? 'h-scroll-mobile' : ''}`}>
      {tracks.map((track) => {
        const playingThis = currentTrack?.id === track.id;
        return (
          <div
            key={track.id}
            className={`track-card ${playingThis ? 'playing' : ''}`}
            onClick={() => playTrackFromList(track, tracks)}
          >
            <div className="cover-wrap">
              <img src={track.coverXl || track.cover || FALLBACK_COVER} alt={track.title} loading="lazy" onError={onImgError} />
              <span className="quality-tag">
                {track.isHiRes ? 'HI-RES' : track.isLossless ? 'LOSSLESS' : track.isFullTrack ? 'FULL 320K' : '30s'}
              </span>
              <button
                className="card-play-fab"
                onClick={(e) => {
                  e.stopPropagation();
                  if (playingThis) togglePlay();
                  else playTrackFromList(track, tracks);
                }}
              >
                {playingThis && isPlaying ? <Pause size={18} /> : <Play size={18} fill="#090812" />}
              </button>
            </div>
            <div className="track-title">{track.title}</div>
            <div className="track-artist">{track.artist}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>{track.source}</span>
              <div style={{ display: 'flex', gap: 2 }}>
                <button
                  className="icon-btn"
                  style={{ padding: 4, color: downloadedIds.has(track.id) ? '#34d399' : undefined }}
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
                  style={{ padding: 4, color: likedIds.has(track.id) ? '#f472b6' : undefined }}
                  title="Like"
                  onClick={(e) => toggleLike(track, e)}
                >
                  <Heart size={15} fill={likedIds.has(track.id) ? '#f472b6' : 'none'} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderTrackTable = (tracks, playlistIdToRemove = null) => (
    <div className="track-list">
      {tracks.map((track, i) => {
        const playingThis = currentTrack?.id === track.id;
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
                color: playingThis ? '#f472b6' : 'rgba(255,255,255,0.45)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {playingThis && isPlaying ? '▶' : i + 1}
            </span>
            <img src={track.cover || FALLBACK_COVER} alt={track.title} onError={onImgError} />
            <div style={{ minWidth: 0 }}>
              <div className="track-title" style={{ color: playingThis ? '#f472b6' : '#fff' }}>
                {track.title}
              </div>
              <div className="track-artist">{track.artist}</div>
            </div>
            <div className="col-album track-artist">{track.album}</div>
            <div className="col-quality">
              <span className="hifi-pill">
                {track.isHiRes ? 'HI-RES' : track.isLossless ? 'LOSSLESS' : track.isFullTrack ? 'FULL 320K' : '30s'}
              </span>
            </div>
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
                <button className="glass-circle-btn" style={{ width: 32, height: 32 }}>
                  {playingThis && isPlaying ? <Pause size={14} /> : <Play size={14} fill="#fff" />}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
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
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={handleNext}
      />

      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-logo">
            <div className="brand-icon">
              <Disc3 size={20} />
            </div>
            <span>RaeFlow</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="hifi-pill">HI-FI</span>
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
            <Home size={18} /> Home & Latest
          </button>
          <button
            className={`nav-btn ${view === 'mood' ? 'active' : ''}`}
            onClick={() => setView('mood')}
          >
            <Wand2 size={18} /> AI Mood Mix
          </button>
          <button
            className={`nav-btn ${view === 'explore' ? 'active' : ''}`}
            onClick={() => setView('explore')}
          >
            <Compass size={18} /> Explore Genres
          </button>
          <button
            className={`nav-btn ${view === 'liked' ? 'active' : ''}`}
            onClick={() => setView('liked')}
          >
            <Heart size={18} /> Liked Songs ({likedTracks.length})
          </button>
          <button
            className={`nav-btn ${view === 'recent' ? 'active' : ''}`}
            onClick={() => setView('recent')}
          >
            <Clock size={18} /> Recently Played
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
        {/* Subtle ambient artwork glow */}
        {currentTrack && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${currentTrack.coverXl || currentTrack.cover})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(90px) saturate(1.5)',
              opacity: 0.16,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Mobile Brand Bar */}
        <div className="mobile-brand-bar">
          <div className="brand-logo" style={{ fontSize: 18 }}>
            <div className="brand-icon" style={{ width: 30, height: 30, borderRadius: 9 }}>
              <Disc3 size={17} />
            </div>
            <span>RaeFlow</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="hifi-pill">HI-FI</span>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="sync-badge"
              style={{ padding: '6px 10px', fontSize: 11 }}
              onClick={() => fetchLatest(true)}
            >
              <span className="pulse-dot" />
              <span>{syncing ? 'Syncing' : 'Live'}</span>
            </button>
            <button
              className="glass-circle-btn"
              style={{ width: 34, height: 34 }}
              onClick={() => setShowHiFiDrawer((s) => !s)}
              title="Hi-Fi Studio & EQ"
            >
              <Sliders size={15} />
            </button>
          </div>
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
              placeholder="Search music, artists, albums..."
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
            <button
              className="sync-badge"
              onClick={() => fetchLatest(true)}
              title="Click to sync latest charts now"
            >
              <span className="pulse-dot" />
              <span>{syncing ? 'Syncing...' : 'Auto-Updated'}</span>
              <RefreshCw size={13} />
            </button>
            <button
              className="glass-circle-btn"
              onClick={() => setShowHiFiDrawer((s) => !s)}
              title="Open Hi-Fi Studio & EQ"
            >
              <Sliders size={17} />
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

                  <div style={{ marginBottom: 18 }}>
                    <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.58)', fontWeight: 500, marginBottom: 4 }}>
                      Good to see you, {userName} ✨
                    </div>
                    <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>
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
                    <button
                      className={`filter-pill ${fullOnly ? 'active' : ''}`}
                      onClick={() => setFullOnly((v) => !v)}
                      style={{ marginLeft: 'auto', fontSize: 12 }}
                    >
                      {fullOnly ? 'Full Songs Only: ON' : 'Full Songs Only: OFF'}
                    </button>
                  </div>

                  {/* Curated & Trending Hero Card */}
                  <section className="curated-hero">
                    <div style={{ position: 'relative', zIndex: 2 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <span className="hifi-pill">CURATED & TRENDING</span>
                        {latestData.updatedAt && (
                          <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.65)' }}>
                            Updated {new Date(latestData.updatedAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                      <h2 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
                        Discover Weekly • Hi-Fi Mix
                      </h2>
                      <p style={{ margin: '0 0 18px', color: 'rgba(255,255,255,0.78)', fontSize: 13.5, maxWidth: 460 }}>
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
                              onClick={() => {
                                setSearchQuery(art.name);
                                setView('search');
                              }}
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
                        <span className="hifi-pill">FULL 320K</span>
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

              {view === 'search' && (
                <>
                  <h2 className="section-title" style={{ marginBottom: 14 }}>
                    {searchQuery ? `Results for “${searchQuery}”` : 'Search All Music'}
                  </h2>
                  {!searchQuery ? (
                    <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14 }}>
                      Type an artist, song, or album above to search across Audius, Deezer, and Apple Music.
                    </div>
                  ) : searchLoading ? (
                    <div style={{ color: 'rgba(255,255,255,0.6)', padding: 20 }}>Searching all music catalogs...</div>
                  ) : searchResults.length === 0 ? (
                    <div style={{ color: 'rgba(255,255,255,0.6)', padding: 20 }}>
                      No tracks found for “{searchQuery}”.
                    </div>
                  ) : (
                    renderTrackTable(searchResults)
                  )}
                </>
              )}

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
                      <Upload size={14} /> Local MP3/FLAC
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
                    Profile & Hi-Res Audio
                  </h2>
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
                            Sign Out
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
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button className="btn-secondary" onClick={() => setShowHiFiDrawer(true)}>
                        <Sliders size={15} /> Open Hi-Res Audio & EQ
                      </button>
                      <button className="btn-secondary" onClick={() => setAutoSync((v) => !v)}>
                        Auto-Sync: {autoSync ? 'ON' : 'OFF'}
                      </button>
                      {installPrompt && (
                        <button className="btn-primary" onClick={handleInstallApp}>
                          <Download size={15} /> Install RaeFlow App
                        </button>
                      )}
                    </div>
                    {!installPrompt && (
                      <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>
                        To install RaeFlow on your phone: open in Chrome (Android) → tap ⋮ → <b>Install app</b>, or Safari (iPhone) → Share → <b>Add to Home Screen</b>.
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
                <span style={{ fontSize: 13 }}>Hi-Fi DSP Engine</span>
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

        {/* Add to My List Modal */}
        {addMenuTrack && (
          <div
            onClick={() => setAddMenuTrack(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.68)',
              backdropFilter: 'blur(8px)',
              zIndex: 50,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: 330,
                background: 'rgba(22, 19, 36, 0.96)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 18,
                padding: 20,
              }}
            >
              <h4 style={{ margin: '0 0 14px', fontSize: 15.5 }}>Add “{addMenuTrack.title}” to My List</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    className="btn-secondary"
                    style={{ justifyContent: 'space-between', borderRadius: 12 }}
                    onClick={() => addTrackToPlaylist(pl.id, addMenuTrack)}
                  >
                    <span>{pl.name}</span>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>
                      {pl.tracks.length} tracks
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* RIGHT-SIDE QUEUE & RECOMMENDATIONS PANEL (Desktop >= 1280px) */}
      <QueuePanel
        queue={queue}
        queueIndex={queueIndex}
        currentTrack={currentTrack}
        recommendedTracks={latestData.fullTracks.length ? latestData.fullTracks : latestData.chartTracks}
        onSelectQueueIndex={(idx) => setQueueIndex(idx)}
        onRemoveFromQueue={(idx) => setQueue((prev) => prev.filter((_, i) => i !== idx))}
        onPlayRecommended={playTrackFromList}
        fallbackCover={FALLBACK_COVER}
      />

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
            <img
              src={currentTrack.cover || FALLBACK_COVER}
              alt={currentTrack.title}
              onError={onImgError}
              style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div className="track-title" style={{ fontSize: 13.5 }}>{currentTrack.title}</div>
              <div className="track-artist" style={{ fontSize: 11.5 }}>
                {currentTrack.artist} • {currentTrack.codec || 'AAC'}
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
          className={`mobile-nav-btn ${view === 'explore' || view === 'search' ? 'active' : ''}`}
          onClick={() => setView('explore')}
        >
          <Compass size={18} />
          <span>Discover</span>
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
              <img className="player-cover" src={currentTrack.cover || FALLBACK_COVER} alt={currentTrack.title} onError={onImgError} />
              <div style={{ minWidth: 0 }}>
                <div className="track-title" style={{ fontSize: 14 }}>
                  {currentTrack.title}
                </div>
                <div className="track-artist" style={{ fontSize: 12 }}>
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
      {/* Immersive Full-Screen Music Player (rendered outside .main-view so backdrop-filter never clips fixed positioning) */}
      <FullPlayer
        open={immersiveMode}
        onClose={() => setImmersiveMode(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        currentTime={currentTime}
        duration={duration}
        onSeek={(t) => {
          if (audioRef.current) audioRef.current.currentTime = t;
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
}
