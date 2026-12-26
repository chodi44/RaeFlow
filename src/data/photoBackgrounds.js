// Auto-generated from uploaded background collection
export const PHOTO_BACKGROUNDS = [
  '/backgrounds/070ae0811e4ad199d95b31c515fc6138.jpg',
  '/backgrounds/0d0553d587573e34670e5e99d33474c7.jpg',
  '/backgrounds/0f321c2f5d5576b55bb9940774dfe69c.jpg',
  '/backgrounds/18b4f65eed418bc41de1e43990bf5cac.jpg',
  '/backgrounds/1955d7af53f652192e4713107c87e72e.jpg',
  '/backgrounds/1cc08fc01181a676f894534fc73f42cf.jpg',
  '/backgrounds/285c432ee01857ede5b72e5a43871d99.jpg',
  '/backgrounds/3021e8b4805dfb3da2a8c013404f3cac.jpg',
  '/backgrounds/35848e2cc446fb559cda83ebfde895c5.jpg',
  '/backgrounds/4d92337419b1b271ee808c34058caef7.jpg',
  '/backgrounds/5a16b96ed1fe949e8515cfe3f9c60435.jpg',
  '/backgrounds/5b67448289080e278095f97de84849dd.jpg',
  '/backgrounds/5d5edc399eaa919f9361d31682bab0c7.jpg',
  '/backgrounds/5daacb7d2182906137a16f072066e46b.jpg',
  '/backgrounds/6256cd0adf6690c6815af6a7931e27c7.jpg',
  '/backgrounds/6d1e052f625cf607f240b40788192dae.jpg',
  '/backgrounds/79c8f1751aa6988538ae3531f9224207.jpg',
  '/backgrounds/80b1499b8912c110dfd4bd7e60db09ce.jpg',
  '/backgrounds/851e880a4deec1905d90e98fabef575a.jpg',
  '/backgrounds/8a2efa90c30b42de90da228b7c5d2641.jpg',
  '/backgrounds/950117d1e39ffe78c5a848d6867fb5c7.jpg',
  '/backgrounds/Aurora to Starry Night.jpg',
  '/backgrounds/b2a536264a9ad5c9bcdb2cf994685896.jpg',
  '/backgrounds/b4247c1ceebcb4337ed9bd24fc8c2b39.jpg',
  '/backgrounds/c04edb59ee28ba913b43e39c7e8e90e4.jpg',
  '/backgrounds/c99c5b413192caaff5d2709e232fa1fa.jpg',
  '/backgrounds/download (1).png',
  '/backgrounds/download (4).jpg',
  '/backgrounds/download (5).jpg',
  '/backgrounds/download (6).jpg',
  '/backgrounds/download (7).jpg',
  '/backgrounds/download (8).jpg',
  '/backgrounds/download (9).jpg',
  '/backgrounds/download.png',
  '/backgrounds/e8ce6d1ab98209301256afc7758d74f2.jpg',
  '/backgrounds/efb4a6438db41953dccdebac00b72041.jpg',
  '/backgrounds/f4edc938b4c82b77b623a63be44c7952.jpg',
  '/backgrounds/f7d30916de37d190aecabf076b19dc96.jpg',
  '/backgrounds/f7debb794a2fbf8ccc7df04336a903a1.jpg',
  '/backgrounds/MuchaTseBle.jpg',
];

const trackBgCache = new Map();
let bgDeck = [];

function nextFromDeck() {
  if (bgDeck.length === 0) {
    bgDeck = [...PHOTO_BACKGROUNDS];
    for (let i = bgDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bgDeck[i], bgDeck[j]] = [bgDeck[j], bgDeck[i]];
    }
  }
  return bgDeck.pop() || PHOTO_BACKGROUNDS[0] || '';
}

export function photoBgFor(track) {
  if (!PHOTO_BACKGROUNDS.length) return '';
  if (!track) return PHOTO_BACKGROUNDS[0] || '';
  const key = track.id || [track.title || '', track.artist || ''].join('-');
  if (trackBgCache.has(key)) return trackBgCache.get(key);
  const chosen = nextFromDeck();
  trackBgCache.set(key, chosen);
  return chosen;
}
