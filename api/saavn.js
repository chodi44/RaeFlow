const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const endpoint = String(req.query.__call || req.query.endpoint || '').trim();
  if (!endpoint) {
    return res.status(400).json({ error: 'Missing __call or endpoint query param' });
  }

  const url = new URL('https://www.jiosaavn.com/api.php');
  url.searchParams.set('__call', endpoint);
  url.searchParams.set('_format', 'json');
  url.searchParams.set('_marker', '0');
  url.searchParams.set('api_version', '4');
  url.searchParams.set('ctx', 'web6dot0');
  url.searchParams.set('cc', 'in');

  for (const [k, v] of Object.entries(req.query || {})) {
    if (['__call', 'endpoint', '_format', '_marker', 'api_version', 'ctx', 'cc'].includes(k)) continue;
    url.searchParams.set(k, Array.isArray(v) ? v[0] : String(v));
  }

  try {
    const upstream = await fetch(url.toString(), {
      headers: {
        'User-Agent': USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)],
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
        Referer: 'https://www.jiosaavn.com/',
        Origin: 'https://www.jiosaavn.com',
        Cookie: 'CT=IN; L=hindi%2Cenglish',
      },
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(text);
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Upstream JioSaavn error' });
  }
}
