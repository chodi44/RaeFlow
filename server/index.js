import express from 'express';
import cors from 'cors';
import { Readable } from 'node:stream';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import forge from 'node-forge';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// In-memory cache for auto-updating latest charts (60s TTL unless ?refresh=1)
const cache = {
  latest: { data: null, ts: 0 },
  genres: new Map(),
};

const CACHE_TTL_MS = 60 * 1000;

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mucify-HiFi-App/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeDeezerTrack(t) {
  if (!t || !t.preview) return null;
  return {
    id: `dz-${t.id}`,
    title: t.title_short || t.title,
    artist: t.artist?.name || 'Unknown Artist',
    artistId: t.artist?.id ? `dz-art-${t.artist.id}` : null,
    album: t.album?.title || 'Single',
    cover: t.album?.cover_medium || t.album?.cover || '',
    coverXl: t.album?.cover_xl || t.album?.cover_big || t.album?.cover_medium || '',
    duration: t.duration || 30,
    previewUrl: t.preview,
    isFullTrack: false,
    source: 'Deezer',
    qualityLabel: 'Hi-Fi DSP • 320k',
    explicit: Boolean(t.explicit_lyrics),
  };
}

function normalizeItunesTrack(t) {
  if (!t || !t.previewUrl) return null;
  const art = (t.artworkUrl100 || '').replace('100x100bb', '600x600bb');
  return {
    id: `it-${t.trackId}`,
    title: t.trackName,
    artist: t.artistName || 'Unknown Artist',
    artistId: t.artistId ? `it-art-${t.artistId}` : null,
    album: t.collectionName || 'Single',
    cover: t.artworkUrl100 || art,
    coverXl: art || t.artworkUrl100 || '',
    duration: t.trackTimeMillis ? Math.round(t.trackTimeMillis / 1000) : 30,
    previewUrl: t.previewUrl,
    isFullTrack: false,
    source: 'Apple Music',
    qualityLabel: 'Hi-Fi DSP • AAC',
    genre: t.primaryGenreName || '',
    releaseDate: t.releaseDate || '',
    explicit: t.trackExplicitness === 'explicit',
  };
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function decryptSaavnUrl(encryptedMediaUrl, is320 = true) {
  if (!encryptedMediaUrl) return '';
  try {
    const encrypted = forge.util.decode64(encryptedMediaUrl);
    const decipher = forge.cipher.createDecipher('DES-ECB', forge.util.createBuffer('38346591'));
    decipher.start({ iv: forge.util.createBuffer('00000000') });
    decipher.update(forge.util.createBuffer(encrypted));
    decipher.finish();
    const decrypted = decipher.output.getBytes();
    const targetBitrate = is320 ? '_320' : '_160';
    return decrypted.replace('_96', targetBitrate).replace(/^http:\/\//i, 'https://');
  } catch {
    return '';
  }
}

async function fetchSaavn(endpoint, params = {}) {
  const url = new URL('https://www.jiosaavn.com/api.php');
  url.searchParams.set('__call', endpoint);
  url.searchParams.set('_format', 'json');
  url.searchParams.set('_marker', '0');
  url.searchParams.set('api_version', '4');
  url.searchParams.set('ctx', 'web6dot0');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  return fetchJson(url.toString(), 6000);
}

function normalizeSaavnSong(s) {
  if (!s || !s.more_info?.encrypted_media_url) return null;
  const is320 = s.more_info['320kbps'] === 'true';
  const streamUrl = decryptSaavnUrl(s.more_info.encrypted_media_url, is320);
  if (!streamUrl) return null;

  const cover = (s.image || '').replace(/^http:\/\//i, 'https://');
  const coverXl = cover.replace(/150x150|50x50/g, '500x500');
  const primaryArtists = Array.isArray(s.more_info?.artistMap?.primary_artists)
    ? s.more_info.artistMap.primary_artists.map((a) => decodeHtml(a.name)).filter(Boolean).join(', ')
    : '';

  return {
    id: `js-${s.id}`,
    title: decodeHtml(s.title || s.song || 'Unknown Title'),
    artist: primaryArtists || decodeHtml(s.subtitle?.split(' - ')[0] || 'Unknown Artist'),
    artistId: s.more_info?.artistMap?.primary_artists?.[0]?.id
      ? `js-art-${s.more_info.artistMap.primary_artists[0].id}`
      : null,
    album: decodeHtml(s.more_info?.album || 'Single'),
    cover: cover || coverXl,
    coverXl: coverXl || cover,
    duration: parseInt(s.more_info?.duration || '0', 10) || 180,
    previewUrl: streamUrl,
    isFullTrack: true,
    source: 'Mucify 320k',
    qualityLabel: is320 ? '320k AAC • FULL' : '160k AAC • FULL',
    releaseDate: s.more_info?.release_date || s.year || '',
    explicit: s.explicit_content === '1',
  };
}

function normalizeAudiusTrack(t) {
  if (!t || !t.id) return null;
  const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
  const artXl = t.artwork?.['1000x1000'] || t.artwork?.['480x480'] || art;
  return {
    id: `au-${t.id}`,
    title: t.title,
    artist: t.user?.name || 'Independent Artist',
    artistId: t.user?.id ? `au-art-${t.user.id}` : null,
    album: t.genre || 'Full Track',
    cover: art,
    coverXl: artXl,
    duration: t.duration || 180,
    previewUrl: `https://discoveryprovider.audius.co/v1/tracks/${t.id}/stream?app_name=Mucify`,
    isFullTrack: true,
    source: 'Audius Hi-Fi',
    qualityLabel: 'FLAC / Full Track',
    genre: t.genre || '',
    releaseDate: t.release_date || t.created_at || '',
    explicit: false,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'mucify-api', time: new Date().toISOString() });
});

// Auto-updating Latest & Trending Music
app.get('/api/music/latest', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  const now = Date.now();
  if (!forceRefresh && cache.latest.data && now - cache.latest.ts < CACHE_TTL_MS) {
    return res.json({ ...cache.latest.data, cached: true });
  }

  const [saavnRes, deezerRes, audiusRes, itunesRes] = await Promise.allSettled([
    fetchSaavn('search.getResults', { q: 'trending hits 2026', p: 1, n: 24 }),
    fetchJson('https://api.deezer.com/chart/0/tracks?limit=24'),
    fetchJson('https://discoveryprovider.audius.co/v1/tracks/trending?limit=24&app_name=Mucify'),
    fetchJson('https://itunes.apple.com/search?term=2026+hits&media=music&entity=song&limit=16'),
  ]);

  const saavnTracks =
    saavnRes.status === 'fulfilled' && Array.isArray(saavnRes.value?.results)
      ? saavnRes.value.results.map(normalizeSaavnSong).filter(Boolean)
      : [];

  const chartTracks =
    deezerRes.status === 'fulfilled' && Array.isArray(deezerRes.value?.data)
      ? deezerRes.value.data.map(normalizeDeezerTrack).filter(Boolean)
      : [];

  const audiusTracks =
    audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)
      ? audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean)
      : [];

  const fullTracks = [...saavnTracks, ...audiusTracks];

  const latestHits =
    itunesRes.status === 'fulfilled' && Array.isArray(itunesRes.value?.results)
      ? itunesRes.value.results.map(normalizeItunesTrack).filter(Boolean)
      : [];

  const payload = {
    updatedAt: new Date().toISOString(),
    chartTracks,
    fullTracks,
    latestHits,
    sources: {
      saavn: saavnRes.status === 'fulfilled',
      deezer: deezerRes.status === 'fulfilled',
      audius: audiusRes.status === 'fulfilled',
      itunes: itunesRes.status === 'fulfilled',
    },
  };

  cache.latest = { data: payload, ts: now };
  res.json({ ...payload, cached: false });
});

function scoreTrackRelevance(track, query) {
  const q = query.toLowerCase().trim();
  const title = (track.title || '').toLowerCase();
  const artist = (track.artist || '').toLowerCase();
  let score = 0;

  if (title === q) score += 100;
  else if (title.startsWith(q)) score += 65;
  else if (title.includes(q)) score += 40;

  if (artist === q) score += 80;
  else if (artist.startsWith(q)) score += 50;
  else if (artist.includes(q)) score += 30;

  // Prefer official/mainstream + full tracks slightly on ties
  if (track.isFullTrack) score += 5;
  return score;
}

function deduplicateTracks(tracks) {
  const seen = new Set();
  const out = [];
  for (const t of tracks) {
    const key = `${(t.title || '').toLowerCase().replace(/[^a-z0-9]/g, '')}::${(t.artist || '').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

// Unified Search across JioSaavn (320k Full Tracks) + Audius (Full Tracks) + Deezer + iTunes
app.get('/api/music/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const fullOnly = req.query.fullOnly === '1';
  if (!q) {
    return res.json({ query: '', tracks: [] });
  }
  const encoded = encodeURIComponent(q);

  const [saavnRes, audiusRes, deezerRes, itunesRes] = await Promise.allSettled([
    fetchSaavn('search.getResults', { q, p: 1, n: 24 }),
    fetchJson(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encoded}&limit=16&app_name=Mucify`, 5000),
    fullOnly ? Promise.resolve(null) : fetchJson(`https://api.deezer.com/search?q=${encoded}&limit=16`, 5000),
    fullOnly ? Promise.resolve(null) : fetchJson(`https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&limit=12`, 5000),
  ]);

  const rawTracks = [];
  if (saavnRes.status === 'fulfilled' && Array.isArray(saavnRes.value?.results)) {
    rawTracks.push(...saavnRes.value.results.map(normalizeSaavnSong).filter(Boolean));
  }
  if (audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)) {
    rawTracks.push(...audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean));
  }
  if (deezerRes.status === 'fulfilled' && Array.isArray(deezerRes.value?.data)) {
    rawTracks.push(...deezerRes.value.data.map(normalizeDeezerTrack).filter(Boolean));
  }
  if (itunesRes.status === 'fulfilled' && Array.isArray(itunesRes.value?.results)) {
    rawTracks.push(...itunesRes.value.results.map(normalizeItunesTrack).filter(Boolean));
  }

  const tracks = deduplicateTracks(rawTracks).sort(
    (a, b) => scoreTrackRelevance(b, q) - scoreTrackRelevance(a, q)
  );

  res.json({ query: q, tracks });
});

// Browse by Genre / Mood (Full-length JioSaavn + Audius tracks first)
app.get('/api/music/genre', async (req, res) => {
  const tag = String(req.query.tag || 'pop').trim().toLowerCase();
  const fullOnly = req.query.fullOnly === '1';
  const cacheKey = `${tag}:${fullOnly ? 'full' : 'all'}`;
  const cached = cache.genres.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS * 5) {
    return res.json({ tag, tracks: cached.tracks, cached: true });
  }

  const encoded = encodeURIComponent(tag);
  const [saavnRes, audiusRes, deezerRes] = await Promise.allSettled([
    fetchSaavn('search.getResults', { q: tag, p: 1, n: 20 }),
    fetchJson(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encoded}&limit=16&app_name=Mucify`, 5000),
    fullOnly ? Promise.resolve(null) : fetchJson(`https://api.deezer.com/search?q=${encoded}&limit=14`, 5000),
  ]);

  const tracks = [];
  if (saavnRes.status === 'fulfilled' && Array.isArray(saavnRes.value?.results)) {
    tracks.push(...saavnRes.value.results.map(normalizeSaavnSong).filter(Boolean));
  }
  if (audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)) {
    tracks.push(...audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean));
  }
  if (!fullOnly && deezerRes.status === 'fulfilled' && Array.isArray(deezerRes.value?.data)) {
    tracks.push(...deezerRes.value.data.map(normalizeDeezerTrack).filter(Boolean));
  }

  cache.genres.set(cacheKey, { tracks, ts: Date.now() });
  res.json({ tag, tracks, cached: false });
});

// Synced & Plain Lyrics via LRCLIB
app.get('/api/music/lyrics', async (req, res) => {
  const artist = String(req.query.artist || '').trim();
  const title = String(req.query.title || '').trim();
  if (!artist || !title) {
    return res.json({ found: false, syncedLyrics: null, plainLyrics: null });
  }

  try {
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`;
    const data = await fetchJson(url, 6000);
    return res.json({
      found: Boolean(data.syncedLyrics || data.plainLyrics),
      syncedLyrics: data.syncedLyrics || null,
      plainLyrics: data.plainLyrics || null,
    });
  } catch {
    try {
      const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`)}`;
      const results = await fetchJson(searchUrl, 6000);
      const first = Array.isArray(results) ? results.find((r) => r.syncedLyrics || r.plainLyrics) : null;
      return res.json({
        found: Boolean(first),
        syncedLyrics: first?.syncedLyrics || null,
        plainLyrics: first?.plainLyrics || null,
      });
    } catch {
      return res.json({ found: false, syncedLyrics: null, plainLyrics: null });
    }
  }
});

// CORS-safe Audio Stream Proxy so Web Audio API Hi-Fi DSP & Visualizer work on all tracks
app.get('/api/music/stream-proxy', async (req, res) => {
  const targetUrl = String(req.query.url || '');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).json({ error: 'Invalid stream URL' });
  }

  try {
    const headers = { 'User-Agent': 'Mucify-HiFi-App/1.0' };
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }
    const upstream = await fetch(targetUrl, { headers, redirect: 'follow' });
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end();
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    res.setHeader('Content-Type', contentType);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    res.status(upstream.status);
    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    res.status(502).json({ error: 'Stream proxy error', message: err.message });
  }
});

// Serve built Vite frontend in production (Render / Railway / Fly.io)
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Mucify Hi-Fi API server running at http://localhost:${PORT}`);
});
