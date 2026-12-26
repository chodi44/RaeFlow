import express from 'express';
import cors from 'cors';
import { Readable } from 'node:stream';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import forge from 'node-forge';
import crypto from 'node:crypto';
import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { inspectAudioFile } from './hifiMetadata.js';

const JWKS_URL =
  process.env.NEON_AUTH_JWKS_URL ||
  'https://ep-lively-frost-brr31mjb.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth/.well-known/jwks.json';
const jwks = createRemoteJWKSet(new URL(JWKS_URL));
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

const DEVICE_SECRET =
  process.env.DEVICE_TOKEN_SECRET ||
  crypto.createHash('sha256').update(process.env.DATABASE_URL || 'raeflow-local-secret').digest('hex');

function signDeviceToken(userId, email) {
  const exp = Date.now() + 90 * 24 * 60 * 60 * 1000; // 90 days
  const payload = Buffer.from(JSON.stringify({ sub: userId, email, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', DEVICE_SECRET).update(payload).digest('base64url');
  return `rf.${payload}.${sig}`;
}

function verifyDeviceToken(token) {
  if (!token || !token.startsWith('rf.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expected = crypto.createHmac('sha256', DEVICE_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.sub || (data.exp && Date.now() > data.exp)) return null;
    return { userId: String(data.sub), email: String(data.email || '') };
  } catch {
    return null;
  }
}

async function verifyAuthUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  if (token.startsWith('rf.')) {
    return verifyDeviceToken(token);
  }
  try {
    const { payload } = await jwtVerify(token, jwks);
    return {
      userId: String(payload.sub || ''),
      email: payload.email ? String(payload.email) : '',
    };
  } catch {
    return null;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');
const MASTERS_DIR = path.resolve(__dirname, '../masters');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(
  cors({
    origin: true,
    credentials: true,
    exposedHeaders: ['set-auth-jwt', 'set-auth-token'],
  })
);
app.use(express.json());

// In-memory cache for auto-updating latest charts (60s TTL) & search (3m TTL)
const cache = {
  latest: { data: null, ts: 0 },
  genres: new Map(),
  search: new Map(),
};

const CACHE_TTL_MS = 60 * 1000;
const SEARCH_CACHE_TTL_MS = 3 * 60 * 1000;

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
];
const getRandomUserAgent = () => USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

async function fetchJson(url, timeoutMs = 8000, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': getRandomUserAgent(),
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
        ...extraHeaders,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function decryptSaavnUrl(encryptedMediaUrl, quality = 'high') {
  if (!encryptedMediaUrl) return '';
  try {
    const encrypted = forge.util.decode64(encryptedMediaUrl);
    const decipher = forge.cipher.createDecipher('DES-ECB', forge.util.createBuffer('38346591'));
    decipher.start({ iv: forge.util.createBuffer('00000000') });
    decipher.update(forge.util.createBuffer(encrypted));
    decipher.finish();
    const decrypted = decipher.output.getBytes();
    const targetBitrate = quality === 'data_saver' ? '_96' : '_320';
    return decrypted.replace('_96', targetBitrate).replace(/^http:\/\//i, 'https://');
  } catch {
    return '';
  }
}

async function fetchSaavn(endpoint, params = {}) {
  const proxyBase = String(
    process.env.SAAVN_PROXY_URL || (process.env.RENDER ? 'https://raeflow.vercel.app/api/saavn' : '')
  ).trim();
  if (proxyBase) {
    try {
      const pUrl = new URL(proxyBase);
      pUrl.searchParams.set('__call', endpoint);
      for (const [k, v] of Object.entries(params)) {
        pUrl.searchParams.set(k, String(v));
      }
      return await fetchJson(pUrl.toString(), 8000);
    } catch {
      // Fallback to direct JioSaavn if proxy fails
    }
  }
  const url = new URL('https://www.jiosaavn.com/api.php');
  url.searchParams.set('__call', endpoint);
  url.searchParams.set('_format', 'json');
  url.searchParams.set('_marker', '0');
  url.searchParams.set('api_version', '4');
  url.searchParams.set('ctx', 'web6dot0');
  url.searchParams.set('cc', 'in');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  return fetchJson(url.toString(), 8000, {
    Referer: 'https://www.jiosaavn.com/',
    Origin: 'https://www.jiosaavn.com',
    Cookie: 'CT=IN; L=hindi%2Cenglish',
  });
}

function normalizeSaavnSong(s, quality = 'high') {
  if (!s || !s.more_info?.encrypted_media_url) return null;
  const is320 = s.more_info['320kbps'] === 'true' && quality !== 'data_saver';
  const streamUrl = decryptSaavnUrl(s.more_info.encrypted_media_url, is320 ? 'high' : 'data_saver');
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
    isLossless: false,
    isHiRes: false,
    codec: 'AAC',
    sampleRate: 44100,
    bitDepth: null,
    source: 'RaeFlow',
    language: s.language || s.more_info?.language || '',
    genre: s.more_info?.genre || '',
    qualityLabel: quality === 'data_saver' ? '96k AAC • SAVER' : is320 ? '320k AAC • FULL' : '160k AAC • FULL',
    releaseDate: s.more_info?.release_date || s.year || '',
    explicit: s.explicit_content === '1',
  };
}

function normalizeAudiusTrack(t) {
  if (!t || !t.id) return null;
  const rawArt = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
  const rawArtXl = t.artwork?.['1000x1000'] || t.artwork?.['480x480'] || rawArt;
  const art = rawArt ? `/api/music/image-proxy?url=${encodeURIComponent(rawArt)}` : '';
  const artXl = rawArtXl ? `/api/music/image-proxy?url=${encodeURIComponent(rawArtXl)}` : '';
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
    isLossless: false,
    isHiRes: false,
    codec: 'MP3',
    sampleRate: 44100,
    bitDepth: null,
    source: 'Audius',
    qualityLabel: '320k MP3 • FULL',
    genre: t.genre || '',
    releaseDate: t.release_date || t.created_at || '',
    explicit: false,
  };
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
    isLossless: false,
    isHiRes: false,
    codec: 'MP3',
    sampleRate: 44100,
    bitDepth: null,
    source: 'Deezer',
    qualityLabel: '128k MP3 • 30s',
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
    isLossless: false,
    isHiRes: false,
    codec: 'AAC',
    sampleRate: 44100,
    bitDepth: null,
    source: 'Apple Music',
    qualityLabel: '256k AAC • 30s',
    genre: t.primaryGenreName || '',
    releaseDate: t.releaseDate || '',
    explicit: t.trackExplicitness === 'explicit',
  };
}

const NEON_AUTH_BASE =
  process.env.NEON_AUTH_URL ||
  'https://ep-lively-frost-brr31mjb.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth';

// Trusted-origin Neon Auth proxy for native Android/iOS APK (avoids Origin: https://localhost rejections)
app.all('/api/neon-auth/*', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
  try {
    const subPath = req.params[0] || '';
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const targetUrl = `${NEON_AUTH_BASE}/${subPath}${qs}`;
    const headers = {
      'Content-Type': req.headers['content-type'] || 'application/json',
      Origin: 'https://raeflow.onrender.com',
      Referer: 'https://raeflow.onrender.com/',
    };
    if (req.headers.authorization) headers.Authorization = req.headers.authorization;
    if (req.headers.cookie) headers.Cookie = req.headers.cookie;

    const bodyToSend = ['GET', 'HEAD'].includes(req.method)
      ? undefined
      : Buffer.isBuffer(req.body)
        ? req.body
        : typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body || {});

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: bodyToSend,
    });
    const setCookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
    if (setCookies.length) {
      res.setHeader(
        'Set-Cookie',
        setCookies.map((c) => c.replace(/;\s*SameSite=Lax/gi, '; SameSite=None; Secure'))
      );
    }
    const ct = upstream.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    const authJwt = upstream.headers.get('set-auth-jwt');
    if (authJwt) res.setHeader('set-auth-jwt', authJwt);
    const authToken = upstream.headers.get('set-auth-token');
    if (authToken) res.setHeader('set-auth-token', authToken);
    res.setHeader('Access-Control-Expose-Headers', 'set-auth-jwt, set-auth-token');
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status).send(buf);
  } catch (err) {
    res.status(502).json({ error: err?.message || 'Auth proxy error' });
  }
});

app.get('/api/auth/mobile-start', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  const callbackURL = `${origin}/api/auth/mobile-callback`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in with Google — RaeFlow</title></head>
<body style="background:#06070f;color:#f5f3f8;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px;">
  <div style="max-width:340px;">
    <h2 style="margin:0 0 8px;">Connecting to Google...</h2>
    <p id="msg" style="color:#a9a6b8;font-size:14px;margin:0 0 18px;">Opening Google Account Picker</p>
    <div id="actions" style="display:none;flex-direction:column;gap:10px;">
      <button onclick="startAuth()" style="padding:12px 24px;border-radius:999px;border:none;background:linear-gradient(135deg,#dcb4e8,#93c5fd);color:#06070f;font-weight:700;font-size:14px;cursor:pointer;">Try Again</button>
      <a href="app.musicuniverse.raeflow://auth-cancel" style="padding:11px 20px;border-radius:999px;border:1px solid rgba(255,255,255,0.2);color:#f5f3f8;text-decoration:none;font-size:13.5px;">Return to RaeFlow</a>
    </div>
  </div>
  <script>
    async function startAuth(){
      var msg = document.getElementById('msg');
      var actions = document.getElementById('actions');
      actions.style.display = 'none';
      msg.textContent = 'Opening Google Account Picker...';
      try {
        var controller = new AbortController();
        var timer = setTimeout(function(){ controller.abort(); }, 10000);
        var r = await fetch('/api/neon-auth/sign-in/social', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          signal: controller.signal,
          body: JSON.stringify({ provider: 'google', callbackURL: ${JSON.stringify(callbackURL)} })
        });
        clearTimeout(timer);
        var d = await r.json();
        if (d && d.url) {
          window.location.replace(d.url);
          return;
        }
        msg.textContent = (d && (d.message || d.error)) || 'Could not start Google sign-in.';
      } catch (e) {
        msg.textContent = 'Connection timed out or failed. Check your internet and try again.';
      }
      actions.style.display = 'flex';
    }
    startAuth();
  </script>
</body></html>`);
});

app.get('/api/auth/mobile-callback', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Returning to RaeFlow</title></head>
<body style="background:#06070f;color:#f5f3f8;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px;">
  <div style="max-width:340px;">
    <h2 style="margin:0 0 8px;">Sign-in Complete</h2>
    <p id="status" style="color:#a9a6b8;font-size:14px;margin:0 0 18px;">Returning to RaeFlow...</p>
    <a id="returnBtn" href="app.musicuniverse.raeflow://auth-callback" style="display:inline-block;padding:13px 26px;border-radius:999px;background:linear-gradient(135deg,#dcb4e8,#93c5fd);color:#06070f;font-weight:700;text-decoration:none;font-size:15px;">Return to RaeFlow</a>
  </div>
  <script>
    (async function(){
      var params = new URLSearchParams(window.location.search);
      var sv = params.get('session_verifier') || params.get('neon_auth_session_verifier') || '';
      try {
        var qsGet = sv ? '?session_verifier=' + encodeURIComponent(sv) : '';
        var sr = await fetch('/api/neon-auth/get-session' + qsGet, { credentials: 'include' });
        var sd = sr.ok ? await sr.json() : null;
        var jwt = sr.headers.get('set-auth-jwt') || '';
        if (!jwt) {
          var tr = await fetch('/api/neon-auth/token' + qsGet, { credentials: 'include' });
          var td = tr.ok ? await tr.json() : {};
          jwt = (td && td.token) || '';
        }
        if (jwt) {
          var dr = await fetch(${JSON.stringify(origin)} + '/api/auth/device-token', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + jwt }
          });
          var dd = dr.ok ? await dr.json() : null;
          if (dd && dd.deviceToken) params.set('token', dd.deviceToken);
        }
        if (sd && sd.user) {
          if (sd.user.id) params.set('id', sd.user.id);
          if (sd.user.name) params.set('name', sd.user.name);
          if (sd.user.email) params.set('email', sd.user.email);
        }
      } catch (e) {}

      var qs = params.toString();
      var customUrl = 'app.musicuniverse.raeflow://auth-callback' + (qs ? '?' + qs : '');
      var isAndroid = /android/i.test(navigator.userAgent);
      var targetUrl = isAndroid
        ? 'intent://auth-callback' + (qs ? '?' + qs : '') + '#Intent;scheme=app.musicuniverse.raeflow;package=app.musicuniverse.raeflow;end'
        : customUrl;

      var btn = document.getElementById('returnBtn');
      btn.href = targetUrl;
      window.location.replace(targetUrl);
      setTimeout(function(){
        document.getElementById('status').textContent = 'Tap the button below if RaeFlow did not open automatically.';
      }, 1200);
    })();
  </script>
</body></html>`);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'raeflow-api', db: Boolean(sql), time: new Date().toISOString() });
});

// Native Android/iOS Google ID Token verification -> 90-day persistent device token
app.post('/api/auth/google-idtoken', async (req, res) => {
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken) return res.status(400).json({ error: 'Missing Google ID token.' });
  try {
    const infoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    const info = await infoRes.json();
    if (!infoRes.ok || !info?.sub || !info?.email) {
      return res.status(401).json({ error: 'Invalid Google ID token.' });
    }
    const userId = `google-${info.sub}`;
    const email = String(info.email).trim().toLowerCase();
    const name = String(info.name || email.split('@')[0]).trim();
    const deviceToken = signDeviceToken(userId, email);
    return res.json({ deviceToken, user: { id: userId, email, name } });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Google token verification failed.' });
  }
});

// Exchange Neon Auth JWT for a 90-day persistent device token (survives mobile browser/app restarts)
app.post('/api/auth/device-token', async (req, res) => {
  const authUser = await verifyAuthUser(req);
  if (!authUser || !authUser.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const deviceToken = signDeviceToken(authUser.userId, authUser.email);
  return res.json({ deviceToken, user: authUser });
});

// Cloud Sync: Load user playlists, likes, history, profile, and playback_state by email or user_id
app.get('/api/user/state', async (req, res) => {
  if (!sql) return res.status(503).json({ error: 'Database not configured' });
  const authUser = await verifyAuthUser(req);
  if (!authUser || !authUser.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const email = (authUser.email || '').trim().toLowerCase();
    const rows = email
      ? await sql`
          SELECT user_id, email, display_name, taste_languages, liked_tracks, recent_tracks,
                 downloaded_tracks, playlists, followed_artists, stats, playback_state, updated_at
          FROM raeflow_user_state
          WHERE LOWER(email) = ${email} OR user_id = ${authUser.userId}
          ORDER BY (LOWER(email) = ${email}) DESC, updated_at DESC
          LIMIT 1
        `
      : await sql`
          SELECT user_id, email, display_name, taste_languages, liked_tracks, recent_tracks,
                 downloaded_tracks, playlists, followed_artists, stats, playback_state, updated_at
          FROM raeflow_user_state
          WHERE user_id = ${authUser.userId}
          LIMIT 1
        `;
    return res.json({ state: rows[0] || null });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load cloud state', message: err.message });
  }
});

// Cloud Sync: Save user playlists, likes, history, and profile to Neon Postgres (unified by email)
app.put('/api/user/state', async (req, res) => {
  if (!sql) return res.status(503).json({ error: 'Database not configured' });
  const authUser = await verifyAuthUser(req);
  if (!authUser || !authUser.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const b = req.body || {};
  const email = (authUser.email || b.email || '').trim().toLowerCase();
  const canonicalKey = email || authUser.userId;
  try {
    await sql`
      INSERT INTO raeflow_user_state (
        user_id, email, display_name, taste_languages, liked_tracks,
        recent_tracks, downloaded_tracks, playlists, followed_artists, stats, updated_at
      ) VALUES (
        ${canonicalKey},
        ${email},
        ${b.displayName || (email ? email.split('@')[0] : 'Music Lover')},
        ${JSON.stringify(b.tasteLanguages || ['English', 'Hindi', 'Telugu'])}::jsonb,
        ${JSON.stringify(b.likedTracks || [])}::jsonb,
        ${JSON.stringify(b.recentTracks || [])}::jsonb,
        ${JSON.stringify(b.downloadedTracks || [])}::jsonb,
        ${JSON.stringify(b.playlists || [])}::jsonb,
        ${JSON.stringify(b.followedArtists || [])}::jsonb,
        ${JSON.stringify(b.stats || { playsCount: 0, artistCounts: {}, songCounts: {} })}::jsonb,
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        email = EXCLUDED.email,
        display_name = EXCLUDED.display_name,
        taste_languages = EXCLUDED.taste_languages,
        liked_tracks = EXCLUDED.liked_tracks,
        recent_tracks = EXCLUDED.recent_tracks,
        downloaded_tracks = EXCLUDED.downloaded_tracks,
        playlists = EXCLUDED.playlists,
        followed_artists = EXCLUDED.followed_artists,
        stats = EXCLUDED.stats,
        updated_at = NOW()
    `;
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save cloud state', message: err.message });
  }
});

// Cross-Device Playback Sync (Spotify Connect style)
app.put('/api/user/playback', async (req, res) => {
  if (!sql) return res.status(503).json({ error: 'Database not configured' });
  const authUser = await verifyAuthUser(req);
  if (!authUser || !authUser.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const email = (authUser.email || '').trim().toLowerCase();
  const canonicalKey = email || authUser.userId;
  const playback = req.body?.playback || null;
  try {
    await sql`
      INSERT INTO raeflow_user_state (user_id, email, playback_state, updated_at)
      VALUES (${canonicalKey}, ${email}, ${JSON.stringify(playback)}::jsonb, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        playback_state = EXCLUDED.playback_state,
        updated_at = NOW()
    `;
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to sync playback', message: err.message });
  }
});

// ==========================================
// LIVE ROOMS, LIT STAGE, DANCING AVATARS, CHAT & VOTING
// ==========================================
const liveRooms = new Map();

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function pruneRoom(room) {
  const now = Date.now();
  for (const [mid, m] of room.members.entries()) {
    if (now - m.lastSeen > 25000) {
      room.members.delete(mid);
    }
  }
  room.reactions = room.reactions.filter((r) => now - r.ts < 5000);
}

function serializeRoom(room) {
  pruneRoom(room);
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    isPrivate: room.isPrivate,
    adminId: room.adminId,
    musicianId: room.musicianId,
    lighting: room.lighting,
    world: room.world || 'concert',
    roomType: room.roomType || 'friends',
    mood: room.mood || 'Hyped',
    queueMode: room.queueMode || 'democratic',
    maxParticipants: room.maxParticipants || 50,
    chatEnabled: room.chatEnabled !== false,
    locked: Boolean(room.locked),
    serverTime: Date.now(),
    playback: room.playback,
    members: Array.from(room.members.values()),
    messages: room.messages.slice(-50),
    reactions: room.reactions,
    requests: room.requests.map((r) => ({ ...r, votesCount: r.voters.length })),
    mutedIds: Array.from(room.mutedIds),
  };
}

app.get('/api/rooms', (_req, res) => {
  const list = [];
  for (const room of liveRooms.values()) {
    pruneRoom(room);
    if (!room.isPrivate) {
      list.push({
        id: room.id,
        code: room.code,
        name: room.name,
        lighting: room.lighting,
        world: room.world || 'concert',
        roomType: room.roomType || 'friends',
        memberCount: room.members.size,
        currentTitle: room.playback?.track?.title || null,
      });
    }
  }
  res.json({ rooms: list });
});

app.post('/api/rooms', (req, res) => {
  const { name, memberId, memberName, avatar, isPrivate, world, roomType, mood } = req.body || {};
  if (!name || !memberId) return res.status(400).json({ error: 'Room name and memberId required' });
  const id = `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const code = makeRoomCode();
  const room = {
    id,
    code,
    name: String(name).slice(0, 40),
    isPrivate: Boolean(isPrivate),
    adminId: memberId,
    musicianId: memberId,
    lighting: roomType === 'lovers' ? 'calm' : 'concert',
    world: ['concert', 'garden', 'alley', 'lovers'].includes(world) ? world : 'concert',
    roomType: ['friends', 'lovers', 'party'].includes(roomType) ? roomType : 'friends',
    mood: String(mood || (roomType === 'lovers' ? 'Romantic' : 'Hyped')).slice(0, 24),
    queueMode: 'democratic',
    maxParticipants: 50,
    chatEnabled: true,
    locked: false,
    revision: 0,
    playback: null,
    members: new Map([
      [
        memberId,
        {
          id: memberId,
          name: String(memberName || 'Host').slice(0, 24),
          avatar: avatar || '🎧',
          dance: 'jump',
          status: 'Listening',
          x: 0,
          z: 0,
          lastSeen: Date.now(),
        },
      ],
    ]),
    messages: [
      {
        id: `sys-${Date.now()}`,
        sender: 'Stage',
        text: `Room "${String(name).slice(0, 40)}" is live! Invite code: ${code}`,
        ts: Date.now(),
      },
    ],
    reactions: [],
    requests: [],
    mutedIds: new Set(),
  };
  liveRooms.set(id, room);
  res.json({ room: serializeRoom(room) });
});

app.post('/api/rooms/join', (req, res) => {
  const { roomId, code, memberId, memberName, avatar } = req.body || {};
  if (!memberId) return res.status(400).json({ error: 'memberId required' });
  let target = roomId ? liveRooms.get(roomId) : null;
  if (!target && code) {
    const cleanCode = String(code).trim().toUpperCase();
    for (const r of liveRooms.values()) {
      if (r.code === cleanCode) {
        target = r;
        break;
      }
    }
  }
  if (!target) return res.status(404).json({ error: 'Room not found' });

  const existing = target.members.get(memberId);
  if (!existing && target.locked) {
    return res.status(403).json({ error: 'Room is locked by the host' });
  }
  if (!existing && target.members.size >= (target.maxParticipants || 50)) {
    return res.status(409).json({ error: 'Room is full' });
  }
  target.members.set(memberId, {
    id: memberId,
    name: String(memberName || existing?.name || 'Guest').slice(0, 24),
    avatar: avatar || existing?.avatar || '🕺',
    dance: existing?.dance || 'sway',
    status: existing?.status || 'Listening',
    x: existing?.x ?? 0,
    z: existing?.z ?? 0,
    lastSeen: Date.now(),
  });
  res.json({ room: serializeRoom(target) });
});

app.get('/api/rooms/:id', (req, res) => {
  const room = liveRooms.get(req.params.id);
  if (!room) return res.status(404).json({ error: 'Room ended' });
  const memberId = String(req.query.memberId || '');
  if (memberId && room.members.has(memberId)) {
    room.members.get(memberId).lastSeen = Date.now();
  }
  res.json({ room: serializeRoom(room) });
});

app.post('/api/rooms/:id/action', (req, res) => {
  const room = liveRooms.get(req.params.id);
  if (!room) return res.status(404).json({ error: 'Room ended' });
  const { type, memberId, payload } = req.body || {};
  const isAdmin = memberId === room.adminId;
  const isMusician = memberId === room.musicianId || isAdmin;

  if (room.members.has(memberId)) {
    room.members.get(memberId).lastSeen = Date.now();
  }

  switch (type) {
    case 'end_room':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      liveRooms.delete(room.id);
      return res.json({ ended: true });
    case 'set_lighting':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (['concert', 'club', 'calm'].includes(payload?.lighting)) {
        room.lighting = payload.lighting;
      }
      break;
    case 'set_world':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (['concert', 'garden', 'alley', 'lovers'].includes(payload?.world)) {
        room.world = payload.world;
      }
      break;
    case 'set_mood':
      if (payload?.mood) {
        room.mood = String(payload.mood).slice(0, 24);
      }
      break;
    case 'set_musician':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (payload?.targetId) room.musicianId = payload.targetId;
      break;
    case 'mute_member':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (payload?.targetId) {
        if (room.mutedIds.has(payload.targetId)) room.mutedIds.delete(payload.targetId);
        else room.mutedIds.add(payload.targetId);
      }
      break;
    case 'kick_member':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (payload?.targetId && payload.targetId !== room.adminId) {
        room.members.delete(payload.targetId);
      }
      break;
    case 'play_track':
      if (!isMusician) return res.status(403).json({ error: 'Musician or Admin only' });
      if (payload?.track) {
        room.revision = (room.revision || 0) + 1;
        room.playback = {
          track: payload.track,
          isPlaying: true,
          startedAt: Date.now(),
          positionSec: payload.positionSec || 0,
          revision: room.revision,
        };
      }
      break;
    case 'toggle_play':
      if (!isMusician || !room.playback) break;
      room.revision = (room.revision || 0) + 1;
      room.playback.revision = room.revision;
      if (room.playback.isPlaying) {
        const elapsed = (Date.now() - room.playback.startedAt) / 1000;
        room.playback.positionSec = (room.playback.positionSec || 0) + elapsed;
        room.playback.isPlaying = false;
      } else {
        room.playback.startedAt = Date.now();
        room.playback.isPlaying = true;
      }
      break;
    case 'seek_track':
      if (!isMusician || !room.playback) break;
      room.revision = (room.revision || 0) + 1;
      room.playback.revision = room.revision;
      room.playback.positionSec = Math.max(0, Number(payload?.positionSec) || 0);
      room.playback.startedAt = Date.now();
      break;
    case 'next_request':
      if (!isMusician || !room.requests.length) break;
      {
        const nextReq = room.requests.shift();
        if (nextReq?.track) {
          room.revision = (room.revision || 0) + 1;
          room.playback = {
            track: nextReq.track,
            isPlaying: true,
            startedAt: Date.now(),
            positionSec: 0,
            revision: room.revision,
          };
        }
      }
      break;
    case 'toggle_lock':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      room.locked = !room.locked;
      break;
    case 'move_avatar':
      if (room.members.has(memberId)) {
        const m = room.members.get(memberId);
        m.x = Math.max(-5, Math.min(5, Number(payload?.x) || 0));
        m.z = Math.max(-5, Math.min(5, Number(payload?.z) || 0));
      }
      break;
    case 'set_queue_mode':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (['host', 'democratic', 'round_robin', 'ai_curated'].includes(payload?.queueMode)) {
        room.queueMode = payload.queueMode;
      }
      break;
    case 'set_status':
      if (room.members.has(memberId) && ['Listening', 'Buffering', 'Sound off'].includes(payload?.status)) {
        room.members.get(memberId).status = payload.status;
      }
      break;
    case 'toggle_chat':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      room.chatEnabled = room.chatEnabled === false;
      break;
    case 'transfer_host':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (payload?.targetId && room.members.has(payload.targetId)) {
        room.adminId = payload.targetId;
        room.musicianId = payload.targetId;
      }
      break;
    case 'reject_request':
      if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
      if (payload?.requestId) {
        room.requests = room.requests.filter((r) => r.id !== payload.requestId);
      }
      break;
    case 'set_dance':
      if (room.members.has(memberId) && ['jump', 'sway', 'spin', 'chill'].includes(payload?.dance)) {
        room.members.get(memberId).dance = payload.dance;
      }
      break;
    case 'chat':
      if (room.chatEnabled === false && !isAdmin) return res.status(403).json({ error: 'Host disabled chat' });
      if (room.mutedIds.has(memberId)) return res.status(403).json({ error: 'You are muted' });
      if (payload?.text && String(payload.text).trim()) {
        const sender = room.members.get(memberId)?.name || 'Guest';
        room.messages.push({
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sender,
          text: String(payload.text).trim().slice(0, 240),
          ts: Date.now(),
        });
        if (room.messages.length > 80) room.messages = room.messages.slice(-80);
      }
      break;
    case 'react':
      if (payload?.emoji) {
        room.reactions.push({
          id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          emoji: String(payload.emoji).slice(0, 4),
          x: 10 + Math.random() * 80,
          ts: Date.now(),
        });
      }
      break;
    case 'request_song':
      if (room.mutedIds.has(memberId)) return res.status(403).json({ error: 'You are muted' });
      if (payload?.track && !room.requests.some((r) => r.track.id === payload.track.id)) {
        room.requests.push({
          id: `req-${Date.now()}`,
          track: payload.track,
          requestedBy: room.members.get(memberId)?.name || 'Guest',
          voters: [memberId],
        });
      }
      break;
    case 'vote_request':
      if (payload?.requestId) {
        const reqItem = room.requests.find((r) => r.id === payload.requestId);
        if (reqItem) {
          if (reqItem.voters.includes(memberId)) {
            reqItem.voters = reqItem.voters.filter((v) => v !== memberId);
          } else {
            reqItem.voters.push(memberId);
          }
          room.requests.sort((a, b) => b.voters.length - a.voters.length);
        }
      }
      break;
    default:
      break;
  }

  res.json({ room: serializeRoom(room) });
});

// Auto-updating Latest & Trending Music
app.get('/api/music/latest', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  const now = Date.now();
  if (!forceRefresh && cache.latest.data && now - cache.latest.ts < CACHE_TTL_MS) {
    return res.json({ ...cache.latest.data, cached: true });
  }

  const [saavnHiRes, saavnEnRes, saavnPaRes, saavnTeRes, audiusRes] = await Promise.allSettled([
    fetchSaavn('content.getTrending', { entity_type: 'song', entity_language: 'hindi' }),
    fetchSaavn('content.getTrending', { entity_type: 'song', entity_language: 'english' }),
    fetchSaavn('content.getTrending', { entity_type: 'song', entity_language: 'punjabi' }),
    fetchSaavn('content.getTrending', { entity_type: 'song', entity_language: 'telugu' }),
    fetchJson('https://discoveryprovider.audius.co/v1/tracks/trending?limit=24&app_name=Mucify'),
  ]);

  const mapSaavnTrending = (r) =>
    r.status === 'fulfilled' && Array.isArray(r.value)
      ? r.value.map(normalizeSaavnSong).filter(Boolean)
      : [];

  const saavnAll = [
    ...mapSaavnTrending(saavnHiRes),
    ...mapSaavnTrending(saavnEnRes),
    ...mapSaavnTrending(saavnPaRes),
    ...mapSaavnTrending(saavnTeRes),
  ];

  const audiusTracks =
    audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)
      ? audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean)
      : [];

  const fullTracks = deduplicateTracks([...saavnAll, ...audiusTracks]).filter(
    (t) => t.isFullTrack !== false
  );
  const chartTracks = fullTracks.slice(0, 30);
  const latestHits = fullTracks.slice(0, 24);

  const payload = {
    updatedAt: new Date().toISOString(),
    chartTracks,
    fullTracks,
    latestHits,
    sources: {
      saavn: saavnAll.length > 0,
      deezer: false,
      audius: audiusRes.status === 'fulfilled',
      itunes: false,
    },
  };

  cache.latest = { data: payload, ts: now };
  res.json({ ...payload, cached: false });
});

function parseUniversalQuery(rawQuery) {
  const q = String(rawQuery || '').trim();
  const lower = q.toLowerCase();
  const stopWords = new Set(['songs', 'song', 'music', 'tracks', 'track', 'playlist', 'playlists', 'play', 'me', 'some', 'best', 'top', 'hits', 'for', 'the', 'a', 'an', 'of', 'and', 'with']);
  const tokens = lower.split(/\s+/).filter((w) => w && !stopWords.has(w));

  const moodMap = {
    morning: 'morning peaceful acoustic',
    romantic: 'romantic love',
    night: 'late night chill lofi',
    relaxing: 'relaxing chill acoustic',
    sleep: 'calm ambient sleep',
    piano: 'soft piano instrumental',
    workout: 'workout gym bass',
    gym: 'workout energy bass',
    bass: 'bass boost edm hiphop',
    party: 'party dance',
    sad: 'sad emotional',
    lofi: 'lofi chill beats',
    focus: 'focus instrumental study',
    '90s': '90s classic retro',
    '80s': '80s retro classic',
    '2000s': '2000s hits',
  };

  let expanded = tokens.join(' ');
  for (const [key, expansion] of Object.entries(moodMap)) {
    if (lower.includes(key) && tokens.length >= 2) {
      expanded = `${tokens.join(' ')} ${expansion.split(' ')[0]}`.trim();
      break;
    }
  }
  return {
    raw: q,
    cleaned: tokens.join(' ') || q,
    expanded: expanded !== lower ? expanded : '',
    tokens,
  };
}

function scoreTrackRelevance(track, query) {
  const q = query.toLowerCase().trim();
  const title = (track.title || '').toLowerCase();
  const artist = (track.artist || '').toLowerCase();
  const album = (track.album || '').toLowerCase();
  const genre = (track.genre || '').toLowerCase();
  const language = (track.language || '').toLowerCase();
  let score = 0;

  if (title === q) score += 100;
  else if (title.startsWith(q)) score += 65;
  else if (title.includes(q)) score += 40;

  if (artist === q) score += 80;
  else if (artist.startsWith(q)) score += 50;
  else if (artist.includes(q)) score += 30;

  if (album.includes(q)) score += 24;
  if (genre.includes(q) || language.includes(q)) score += 20;

  // Multi-word natural language token matching
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  if (words.length > 1) {
    const hay = `${title} ${artist} ${album} ${genre} ${language}`;
    for (const w of words) {
      if (hay.includes(w)) score += 12;
    }
  }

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

async function fetchArchiveTracks(query, limit = 8) {
  try {
    const clean = String(query || '').replace(/[^\w\s]/g, ' ').trim();
    if (!clean) return [];
    const url = `https://archive.org/advancedsearch.php?q=mediatype:audio+AND+(${encodeURIComponent(clean)})&fl[]=identifier,title,creator&rows=${limit}&output=json`;
    const data = await fetchJson(url, 4500);
    const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
    return docs
      .filter((d) => d.identifier && d.title)
      .map((d) => ({
        id: `ia-${d.identifier}`,
        title: decodeHtml(Array.isArray(d.title) ? d.title[0] : d.title),
        artist: decodeHtml(Array.isArray(d.creator) ? d.creator[0] : d.creator || 'Internet Archive'),
        album: 'Internet Archive',
        cover: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        coverXl: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        duration: 0,
        previewUrl: `/api/music/archive-stream/${encodeURIComponent(d.identifier)}`,
        isFullTrack: true,
        isLossless: false,
        isHiRes: false,
        codec: 'MP3',
        sampleRate: 44100,
        bitDepth: null,
        source: 'Archive',
        qualityLabel: 'FULL AUDIO',
      }));
  } catch {
    return [];
  }
}

app.get('/api/music/archive-stream/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).end();
  try {
    const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(id)}/files`, 5000);
    const files = Array.isArray(meta?.result) ? meta.result : [];
    const audioFile =
      files.find((f) => /\.(mp3|m4a|ogg|flac|wav)$/i.test(f.name || '') && !/sample/i.test(f.name || '')) ||
      files.find((f) => /\.(mp3|ogg|flac)$/i.test(f.name || ''));
    if (!audioFile?.name) return res.status(404).end();
    const directUrl = `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(audioFile.name)}`;
    return res.redirect(302, directUrl);
  } catch {
    return res.status(502).end();
  }
});

// Unified Search across JioSaavn (320k Full Tracks) + Audius + Internet Archive (Full Tracks Only)
app.get('/api/music/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const fullOnly = req.query.fullOnly === '1';
  const quality = req.query.quality === 'data_saver' ? 'data_saver' : 'high';
  if (!q) {
    return res.json({ query: '', tracks: [] });
  }
  const cacheKey = `${q.toLowerCase()}:${quality}`;
  const cached = cache.search.get(cacheKey);
  if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
    return res.json({ query: q, tracks: cached.tracks, cached: true });
  }
  const parsed = parseUniversalQuery(q);
  const searchQueryTerm = parsed.cleaned || q;
  const encoded = encodeURIComponent(searchQueryTerm);

  const tasks = [
    fetchSaavn('search.getResults', { q: searchQueryTerm, p: 1, n: 40 }),
    fetchSaavn('autocomplete.get', { cc: 'in', includeMetaTags: 1, query: q }),
    fetchJson(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encoded}&limit=16&app_name=Mucify`, 5500),
    fetchArchiveTracks(searchQueryTerm, 6),
  ];
  if (parsed.expanded && parsed.expanded !== searchQueryTerm) {
    tasks.push(fetchSaavn('search.getResults', { q: parsed.expanded, p: 1, n: 20 }));
  }

  const [saavnRes, autoRes, audiusRes, archiveRes, expandedRes] = await Promise.allSettled(tasks);

  const rawTracks = [];
  if (saavnRes.status === 'fulfilled' && Array.isArray(saavnRes.value?.results)) {
    rawTracks.push(...saavnRes.value.results.map((s) => normalizeSaavnSong(s, quality)).filter(Boolean));
  }
  if (expandedRes?.status === 'fulfilled' && Array.isArray(expandedRes.value?.results)) {
    rawTracks.push(...expandedRes.value.results.map((s) => normalizeSaavnSong(s, quality)).filter(Boolean));
  }
  // Resolve top autocomplete song IDs (finds tracks like Morni - Darshan Raval that search.getResults misses)
  if (autoRes.status === 'fulfilled' && Array.isArray(autoRes.value?.songs?.data) && autoRes.value.songs.data.length) {
    const pids = autoRes.value.songs.data.map((s) => s.id).filter(Boolean).slice(0, 8);
    if (pids.length) {
      try {
        const details = await fetchSaavn('song.getDetails', { pids: pids.join(',') });
        const list = Array.isArray(details?.songs) ? details.songs : Object.values(details || {}).filter((v) => v && v.id);
        rawTracks.push(...list.map((s) => normalizeSaavnSong(s, quality)).filter(Boolean));
      } catch {}
    }
  }
  if (audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)) {
    rawTracks.push(...audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean));
  }
  if (archiveRes.status === 'fulfilled' && Array.isArray(archiveRes.value)) {
    rawTracks.push(...archiveRes.value);
  }
  // If multi-word query returned 0 tracks (e.g. strict regional index on cloud IP), retry first keyword + fallback mirror
  if (rawTracks.length === 0) {
    const firstWord = q.split(/\s+/)[0];
    if (firstWord && firstWord.toLowerCase() !== q.toLowerCase()) {
      try {
        const broad = await fetchSaavn('search.getResults', { q: firstWord, p: 1, n: 24 });
        if (Array.isArray(broad?.results)) {
          rawTracks.push(...broad.results.map((s) => normalizeSaavnSong(s, quality)).filter(Boolean));
        }
      } catch {}
    }
  }

  // Strictly full-length tracks only (no 30s half-song previews)
  const tracks = deduplicateTracks(rawTracks.filter((t) => t.isFullTrack !== false)).sort(
    (a, b) => scoreTrackRelevance(b, q) - scoreTrackRelevance(a, q)
  );

  cache.search.set(cacheKey, { tracks, ts: Date.now() });
  res.json({ query: q, tracks });
});

// Browse by Genre / Mood (Full-length JioSaavn + Audius tracks only)
app.get('/api/music/genre', async (req, res) => {
  const tag = String(req.query.tag || 'pop').trim().toLowerCase();
  const cacheKey = `${tag}:full`;
  const cached = cache.genres.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS * 5) {
    return res.json({ tag, tracks: cached.tracks, cached: true });
  }

  const encoded = encodeURIComponent(tag);
  const [saavnRes, audiusRes] = await Promise.allSettled([
    fetchSaavn('search.getResults', { q: tag, p: 1, n: 24 }),
    fetchJson(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encoded}&limit=16&app_name=Mucify`, 5000),
  ]);

  const tracks = [];
  if (saavnRes.status === 'fulfilled' && Array.isArray(saavnRes.value?.results)) {
    tracks.push(...saavnRes.value.results.map(normalizeSaavnSong).filter(Boolean));
  }
  if (audiusRes.status === 'fulfilled' && Array.isArray(audiusRes.value?.data)) {
    tracks.push(...audiusRes.value.data.map(normalizeAudiusTrack).filter(Boolean));
  }

  cache.genres.set(cacheKey, { tracks, ts: Date.now() });
  res.json({ tag, tracks, cached: false });
});

// Smart Recommendation Engine (Similar Songs, Same Artist, Album, Genre, Mood)
app.post('/api/music/recommend', async (req, res) => {
  const {
    track = {},
    mode = 'similar',
    queryHint = '',
    likedIds = [],
    likedArtists = [],
    skippedIds = [],
    recentIds = [],
    limit = 15,
    quality = 'high',
  } = req.body || {};

  if (!track || (!track.title && !track.artist && !queryHint)) {
    return res.json({ tracks: [] });
  }

  const primaryArtist = String(track.artist || '').split(',')[0].trim();
  const album = String(track.album || '').trim();
  const genre = String(track.genre || '').trim();
  const mood = String(track.mood || '').trim();
  const language = String(track.language || '').trim();

  const queries = [];
  if (mode === 'artist' && primaryArtist) {
    queries.push(primaryArtist);
  } else if (mode === 'album' && album && album.toLowerCase() !== 'single') {
    queries.push(`${album} ${primaryArtist}`.trim());
  } else if (mode === 'genre' && (genre || queryHint)) {
    queries.push(genre || queryHint);
  } else if (mode === 'mood' && (mood || queryHint || language)) {
    queries.push(`${mood || queryHint} ${language}`.trim());
  } else {
    // 'similar' — combine multiple real signals for diverse, cohesive autoplay
    if (queryHint) queries.push(queryHint);
    if (primaryArtist) queries.push(`${primaryArtist} ${language}`.trim());
    if (mood || genre) queries.push(`${mood || genre} ${language}`.trim());
    if (Array.isArray(likedArtists) && likedArtists.length && Math.random() < 0.5) {
      queries.push(likedArtists[0]);
    }
    if (!queries.length) queries.push(track.title || 'trending');
  }

  const uniqueQueries = [...new Set(queries.filter(Boolean))].slice(0, 3);
  const fetched = await Promise.allSettled(
    uniqueQueries.flatMap((q) => [
      fetchSaavn('search.getResults', { q, p: 1, n: 20 }),
      fetchJson(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&limit=10&app_name=Mucify`, 4500),
    ])
  );

  const raw = [];
  for (let i = 0; i < fetched.length; i++) {
    const r = fetched[i];
    if (r.status !== 'fulfilled') continue;
    if (Array.isArray(r.value?.results)) {
      raw.push(...r.value.results.map((s) => normalizeSaavnSong(s, quality)).filter(Boolean));
    } else if (Array.isArray(r.value?.data)) {
      raw.push(...r.value.data.map(normalizeAudiusTrack).filter(Boolean));
    }
  }

  const excluded = new Set([track.id, ...skippedIds, ...recentIds].filter(Boolean));
  const likedArtistSet = new Set((likedArtists || []).map((a) => String(a).toLowerCase()));
  const likedIdSet = new Set(likedIds || []);

  const candidates = deduplicateTracks(raw.filter((t) => t && t.isFullTrack !== false && t.previewUrl && !excluded.has(t.id)));

  const scored = candidates.map((c) => {
    let score = 0;
    const cArtist = String(c.artist || '').toLowerCase();
    const pArtist = primaryArtist.toLowerCase();
    if (mode === 'artist' && pArtist && cArtist.includes(pArtist)) score += 60;
    else if (mode === 'similar' && pArtist && cArtist.includes(pArtist)) score += 10; // avoid artist spam in similar mode
    if (mode === 'album' && album && String(c.album || '').toLowerCase().includes(album.toLowerCase())) score += 70;
    if (language && String(c.language || '').toLowerCase() === language.toLowerCase()) score += 18;
    if (genre && String(c.genre || '').toLowerCase().includes(genre.toLowerCase())) score += 16;
    if (likedArtistSet.has(cArtist.split(',')[0].trim())) score += 14;
    if (likedIdSet.has(c.id)) score += 8;
    // Slight jitter so consecutive queues stay fresh
    score += Math.random() * 6;
    return { track: c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  res.json({ tracks: scored.slice(0, limit).map((s) => s.track) });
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

const FALLBACK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#8b5cf6'/><stop offset='50%' stop-color='#ec4899'/><stop offset='100%' stop-color='#f97316'/></linearGradient></defs><rect width='200' height='200' rx='24' fill='url(%23g)'/><circle cx='100' cy='100' r='36' fill='rgba(255,255,255,0.2)'/><path d='M108 72v42.5a13.5 13.5 0 1 1-6-11.2V80h20v10h-14z' fill='white'/></svg>`;

// Image proxy with fast 2.5s timeout + clean 200 SVG fallback (eliminates 502/503/timeout console errors)
app.get('/api/music/image-proxy', async (req, res) => {
  const targetUrl = String(req.query.url || '');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    res.setHeader('Content-Type', 'image/svg+xml');
    return res.status(200).send(FALLBACK_SVG);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const upstream = await fetch(targetUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mucify-HiFi-App/1.0' },
    });
    if (!upstream.ok) {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(200).send(FALLBACK_SVG);
    }
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.status(200).send(buf);
  } catch {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(FALLBACK_SVG);
  } finally {
    clearTimeout(timer);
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
    if (req.query.download === '1') {
      const rawName = String(req.query.filename || 'RaeFlow-Track')
        .replace(/[^a-zA-Z0-9 _.-]/g, '')
        .trim() || 'RaeFlow-Track';
      const ext = contentType.includes('mp4') || contentType.includes('aac')
        ? '.m4a'
        : contentType.includes('flac')
          ? '.flac'
          : contentType.includes('wav')
            ? '.wav'
            : '.mp3';
      res.setHeader('Content-Disposition', `attachment; filename="${rawName}${ext}"`);
    }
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

// Hi-Res Lossless Master Catalog (only verified FLAC / WAV masters)
app.get('/api/hifi/masters', (_req, res) => {
  if (!fs.existsSync(MASTERS_DIR)) {
    return res.json({ masters: [] });
  }
  const files = fs.readdirSync(MASTERS_DIR).filter((f) => /\.(flac|wav|m4a|mp3)$/i.test(f));
  const masters = files.map((file) => {
    const fullPath = path.join(MASTERS_DIR, file);
    const meta = inspectAudioFile(fullPath);
    const rateKhz = meta.sampleRate ? `${(meta.sampleRate / 1000).toFixed(1)} kHz` : '';
    const bits = meta.bitDepth ? `${meta.bitDepth}-bit` : '';
    const specLabel = [bits, rateKhz].filter(Boolean).join(' / ');
    return {
      id: `master-${encodeURIComponent(file)}`,
      title: file.replace(/\.[^/.]+$/, ''),
      artist: 'Master Studio',
      album: meta.qualityTier,
      cover: '',
      coverXl: '',
      duration: 0,
      previewUrl: `/api/hifi/stream/${encodeURIComponent(file)}`,
      isFullTrack: true,
      isLossless: meta.isLossless,
      isHiRes: meta.isHiRes,
      codec: meta.codec,
      sampleRate: meta.sampleRate,
      bitDepth: meta.bitDepth,
      sha256: meta.sha256,
      source: 'Master Vault',
      qualityLabel: specLabel ? `${meta.codec} • ${specLabel}` : meta.codec,
    };
  });
  res.json({ masters });
});

// Bit-exact HTTP 206 Range Streaming for Master Files (No transcoding)
app.get('/api/hifi/stream/:file', (req, res) => {
  const safeName = path.basename(req.params.file);
  const fullPath = path.join(MASTERS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Master file not found' });
  }
  const meta = inspectAudioFile(fullPath);
  const stat = fs.statSync(fullPath);
  const total = stat.size;
  const ext = path.extname(safeName).toLowerCase();
  const mime =
    ext === '.flac'
      ? 'audio/flac'
      : ext === '.wav'
        ? 'audio/wav'
        : ext === '.m4a'
          ? 'audio/mp4'
          : 'audio/mpeg';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mime);
  res.setHeader('ETag', `"${meta.sha256}"`);
  res.setHeader('X-Audio-Codec', meta.codec);
  if (meta.sampleRate) res.setHeader('X-Audio-Sample-Rate', String(meta.sampleRate));
  if (meta.bitDepth) res.setHeader('X-Audio-Bit-Depth', String(meta.bitDepth));

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10) || 0;
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
    if (start >= total || end >= total || start > end) {
      return res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(fullPath, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', total);
    fs.createReadStream(fullPath).pipe(res);
  }
});

// Native App Release Registry & Distribution (Android APK + iOS Apple-supported metadata)
const DOWNLOADS_DIR = path.join(__dirname, '..', 'releases');
const RELEASES_FILE = path.join(__dirname, 'releases.json');
const ADMIN_RELEASE_KEY = process.env.ADMIN_RELEASE_KEY || 'raeflow-admin';

function compareSemver(a = '1.0.0', b = '1.0.0') {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function loadReleasesState() {
  try {
    if (fs.existsSync(RELEASES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RELEASES_FILE, 'utf8'));
      if (!parsed.contentManifest) {
        parsed.contentManifest = {
          version: '1.0.0',
          notes: 'Initial content & theme configuration',
          themeAccent: '#dcb4e8',
          featuredPrompts: ['Morning', 'Romantic Hindi songs', 'Soft piano', 'Arijit Singh', '90s music'],
          updatedAt: new Date().toISOString(),
        };
      }
      if (!Array.isArray(parsed.contentManifestHistory)) parsed.contentManifestHistory = [];
      return parsed;
    }
  } catch {}
  return {
    latestVersion: '1.0.6',
    announcement: '',
    contentManifest: {
      version: '1.0.0',
      notes: 'Initial content & theme configuration',
      themeAccent: '#dcb4e8',
      featuredPrompts: ['Morning', 'Romantic Hindi songs', 'Soft piano', 'Arijit Singh', '90s music'],
      updatedAt: new Date().toISOString(),
    },
    contentManifestHistory: [],
    ios: {
      status: 'xcode_only',
      latestVersion: '1.0.6',
      releaseNotes: 'Initial native iOS SwiftUI + AVAudioEngine release.',
      url: '',
      notes: 'Native iOS Xcode project (ios/App) is ready. Direct .ipa download alone cannot install on iOS; distribute via TestFlight, App Store, or an Apple-eligible marketplace.',
    },
    releases: [
      {
        version: '1.0.6',
        platform: 'android',
        fileName: 'raeflow-1.0.6.apk',
        releaseNotes: '• Fixed Android keyboard pushing Mini Player over Search bar\n• Fixed /api/neon-auth JSON proxy body (fixes Google & Email login in APK)',
        downloadCount: 0,
        outdated: false,
        publishedAt: new Date().toISOString(),
      },
      {
        version: '1.0.5',
        platform: 'android',
        fileName: 'raeflow-1.0.5.apk',
        releaseNotes: 'Media3 MediaSessionService notification & ExoPlayer.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T18:54:00.000Z',
      },
      {
        version: '1.0.4',
        platform: 'android',
        fileName: 'raeflow-1.0.4.apk',
        releaseNotes: 'Android Credential Manager Google Sign-In & Custom Tab fallback.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T18:49:00.000Z',
      },
      {
        version: '1.0.3',
        platform: 'android',
        fileName: 'raeflow-1.0.3.apk',
        releaseNotes: 'Android Back button, native auth proxy & Continue as Guest.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T18:38:00.000Z',
      },
      {
        version: '1.0.2',
        platform: 'android',
        fileName: 'raeflow-1.0.2.apk',
        releaseNotes: 'Fixed status bar & navigation bar overlap.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T18:32:00.000Z',
      },
      {
        version: '1.0.1',
        platform: 'android',
        fileName: 'raeflow-1.0.1.apk',
        releaseNotes: 'Google Sign-In bridge & in-place update support.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T18:18:00.000Z',
      },
      {
        version: '1.0.0',
        platform: 'android',
        fileName: 'raeflow-1.0.0.apk',
        releaseNotes: 'Initial native Android release.',
        downloadCount: 0,
        outdated: true,
        publishedAt: '2026-12-26T00:00:00.000Z',
      },
    ],
  };
}

function saveReleasesState(state) {
  try {
    fs.writeFileSync(RELEASES_FILE, JSON.stringify(state, null, 2));
  } catch {}
}

app.get('/api/updates/check', (req, res) => {
  const state = loadReleasesState();
  const platform = String(req.query.platform || 'web').toLowerCase();
  const currentAppVersion = String(req.query.appVersion || '1.0.0').trim();
  const currentContentVersion = String(req.query.contentVersion || '1.0.0').trim();

  const latestAndroid =
    state.releases?.find((r) => r.version === state.latestVersion) || state.releases?.[0] || null;
  const apkExists = Boolean(
    latestAndroid?.fileName && fs.existsSync(path.join(DOWNLOADS_DIR, path.basename(latestAndroid.fileName)))
  );

  let appUpdateAvailable = false;
  let latestAppVersion = currentAppVersion;
  let appReleaseNotes = '';

  if (platform === 'android' && latestAndroid) {
    latestAppVersion = state.latestVersion || latestAndroid.version;
    appReleaseNotes = latestAndroid.releaseNotes || '';
    appUpdateAvailable = apkExists && compareSemver(latestAppVersion, currentAppVersion) > 0;
  } else if (platform === 'ios') {
    latestAppVersion = state.ios?.latestVersion || '1.0.0';
    appReleaseNotes = state.ios?.releaseNotes || state.ios?.notes || '';
    appUpdateAvailable = compareSemver(latestAppVersion, currentAppVersion) > 0;
  }

  const manifest = state.contentManifest || { version: '1.0.0' };
  const contentUpdateAvailable = compareSemver(manifest.version, currentContentVersion) > 0;

  res.json({
    platform,
    currentAppVersion,
    latestAppVersion,
    appUpdateAvailable,
    appReleaseNotes,
    androidApkUrl: apkExists ? `/api/releases/download/android?version=${encodeURIComponent(latestAppVersion)}` : '',
    iosDistribution: state.ios || {},
    contentUpdateAvailable,
    contentManifest: contentUpdateAvailable ? manifest : { version: manifest.version },
    announcement: state.announcement || '',
  });
});

app.get('/api/releases', (_req, res) => {
  const state = loadReleasesState();
  const enriched = (state.releases || []).map((r) => {
    const apkPath = path.join(DOWNLOADS_DIR, path.basename(r.fileName || ''));
    const exists = Boolean(r.fileName && fs.existsSync(apkPath));
    const sizeBytes = exists ? fs.statSync(apkPath).size : 0;
    return { ...r, hasApk: exists, sizeBytes };
  });
  res.json({ ...state, releases: enriched });
});

app.get('/api/releases/download/android', (req, res) => {
  const state = loadReleasesState();
  const requestedVersion = String(req.query.version || '').trim();
  const release =
    (requestedVersion
      ? state.releases.find((r) => r.version === requestedVersion)
      : state.releases.find((r) => r.version === state.latestVersion && !r.outdated) || state.releases[0]) || null;

  if (!release || !release.fileName) {
    return res.status(404).json({ error: 'No Android APK release is currently published.' });
  }
  const safeName = path.basename(release.fileName);
  const apkPath = path.join(DOWNLOADS_DIR, safeName);
  if (!fs.existsSync(apkPath)) {
    return res.status(404).json({ error: 'Android APK binary file is not available on this server yet.' });
  }
  release.downloadCount = (release.downloadCount || 0) + 1;
  saveReleasesState(state);

  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="RaeFlow-v${release.version}.apk"`);
  res.setHeader('Content-Length', fs.statSync(apkPath).size);
  fs.createReadStream(apkPath).pipe(res);
});

app.post('/api/releases/admin', express.json({ limit: '60mb' }), (req, res) => {
  const { adminKey, action, payload = {} } = req.body || {};
  if (adminKey !== ADMIN_RELEASE_KEY) {
    return res.status(403).json({ error: 'Invalid administrator release key.' });
  }
  const state = loadReleasesState();

  if (action === 'publish_announcement') {
    state.announcement = String(payload.announcement || '').trim();
  } else if (action === 'update_ios') {
    state.ios = {
      status: ['xcode_only', 'testflight', 'appstore', 'web_distribution', 'unavailable'].includes(payload.status)
        ? payload.status
        : state.ios.status,
      latestVersion: String(payload.latestVersion || state.ios?.latestVersion || '1.0.0').trim(),
      releaseNotes: String(payload.releaseNotes || state.ios?.releaseNotes || '').trim(),
      url: String(payload.url || '').trim(),
      notes: String(payload.notes || state.ios.notes).trim(),
    };
  } else if (action === 'publish_content') {
    const version = String(payload.version || '').trim();
    if (!version) return res.status(400).json({ error: 'Content version is required.' });
    state.contentManifestHistory = [
      state.contentManifest,
      ...(state.contentManifestHistory || []),
    ].slice(0, 10);
    state.contentManifest = {
      version,
      notes: String(payload.notes || 'Content & theme update').trim(),
      themeAccent: String(payload.themeAccent || state.contentManifest?.themeAccent || '#dcb4e8').trim(),
      featuredPrompts: Array.isArray(payload.featuredPrompts) && payload.featuredPrompts.length
        ? payload.featuredPrompts
        : state.contentManifest?.featuredPrompts || [],
      updatedAt: new Date().toISOString(),
    };
  } else if (action === 'rollback_content') {
    const prev = (state.contentManifestHistory || []).shift();
    if (!prev) return res.status(400).json({ error: 'No previous content version available to roll back to.' });
    state.contentManifest = prev;
  } else if (action === 'set_latest') {
    const v = String(payload.version || '').trim();
    if (v) state.latestVersion = v;
  } else if (action === 'mark_outdated') {
    const v = String(payload.version || '').trim();
    state.releases = state.releases.map((r) =>
      r.version === v ? { ...r, outdated: Boolean(payload.outdated) } : r
    );
  } else if (action === 'publish_android') {
    const version = String(payload.version || '').trim();
    if (!version) return res.status(400).json({ error: 'Version is required.' });
    const fileName = `raeflow-${version.replace(/[^a-zA-Z0-9._-]/g, '_')}.apk`;
    if (payload.apkBase64) {
      fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
      const buf = Buffer.from(String(payload.apkBase64).replace(/^data:[^;]+;base64,/, ''), 'base64');
      fs.writeFileSync(path.join(DOWNLOADS_DIR, fileName), buf);
    }
    if (payload.markPreviousOutdated) {
      state.releases = state.releases.map((r) => ({ ...r, outdated: true }));
    }
    const existingIdx = state.releases.findIndex((r) => r.version === version);
    const entry = {
      version,
      platform: 'android',
      fileName: payload.apkBase64 ? fileName : state.releases[existingIdx]?.fileName || 'raeflow-1.0.0.apk',
      releaseNotes: String(payload.releaseNotes || '').trim(),
      downloadCount: existingIdx >= 0 ? state.releases[existingIdx].downloadCount || 0 : 0,
      outdated: false,
      publishedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) state.releases[existingIdx] = entry;
    else state.releases.unshift(entry);
    state.latestVersion = version;
  }

  saveReleasesState(state);
  res.json({ ok: true, state });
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
