// The Ember Belt sector: every place worth reaching, generated once from the
// fixed seed so the map never moves between runs. Sites carry their own
// survey yield, colour and discovery text; the renderer and the log read
// straight from these records.
import { ASTEROIDS, SECTOR_H, SECTOR_W, YIELD } from './config.js';
import { mulberry32, pointIn, rollInt } from './random.js';

// The six survey sites. `kind` decides the yield table; `blurb` is what the
// discovery log prints when the survey completes.
const SITE_DEFS = [
  {
    id: 'veyra', name: 'VEYRA', kind: 'volcanic',
    x: 3350, y: 620, radius: 74,
    colour: '#e2583e', dark: '#7a2418', glow: 'rgba(226, 88, 62, 0.5)',
    yields: ['xenocryst', 'xenocryst', 'helium3'],
    blurb: 'Magma vents rich in xenocryst — crystal veins glow through the crust.',
  },
  {
    id: 'mirell', name: 'MIRELL', kind: 'ice',
    x: 820, y: 560, radius: 62,
    colour: '#bfe6ff', dark: '#5d8fb0', glow: 'rgba(160, 210, 255, 0.45)',
    yields: ['ice', 'ice', 'helium3'],
    blurb: 'A frozen ocean moon. Core samples read clean water ice, metres thick.',
  },
  {
    id: 'sable', name: 'SABLE REACH', kind: 'rings',
    x: 3950, y: 2150, radius: 88,
    colour: '#d9a05b', dark: '#8a5a28', glow: 'rgba(217, 160, 91, 0.45)',
    yields: ['helium3', 'helium3', 'ice'],
    blurb: 'A ringed giant. Scoops from the inner ring run heavy with helium-3.',
  },
  {
    id: 'hollow', name: 'THE HOLLOW', kind: 'derelict',
    x: 1150, y: 2350, radius: 58,
    colour: '#9d8cff', dark: '#4a3d99', glow: 'rgba(157, 140, 255, 0.5)',
    yields: ['relic', 'relic', 'xenocryst'],
    blurb: 'A dead beacon, older than the Belt charts. Its core still hums.',
  },
  {
    id: 'pyrra', name: 'PYRRA', kind: 'desert',
    x: 2450, y: 2650, radius: 70,
    colour: '#e0a458', dark: '#96682c', glow: 'rgba(224, 164, 88, 0.4)',
    yields: ['xenocryst', 'ice', 'helium3'],
    blurb: 'Dune seas over buried riverbeds — xenocryst and ice in one survey.',
  },
  {
    id: 'nadir', name: 'NADIR DEEP', kind: 'dark',
    x: 2450, y: 1500, radius: 54,
    colour: '#5e6b7a', dark: '#2c3540', glow: 'rgba(120, 140, 165, 0.4)',
    yields: ['relic', 'helium3', 'xenocryst'],
    blurb: 'A cold planetoid off every lane. Relic fragments in the regolith.',
  },
];

const RESOURCE_LABEL = {
  helium3: 'HELIUM-3',
  xenocryst: 'XENOCRYST',
  ice: 'WATER ICE',
  relic: 'RELICS',
};

/** Build the whole sector from a seed. Pure: same seed, same sector. */
export function buildSector(seed) {
  const rand = mulberry32(seed);

  const sites = SITE_DEFS.map((def) => {
    const found = {};
    for (const kind of def.yields) {
      const table = YIELD[kind];
      found[kind] = (found[kind] ?? 0) + rollInt(rand, table.min, table.max);
    }
    return {
      ...def,
      surveyed: false,
      surveyProgress: 0,
      found,
      // A few craters / surface marks, placed by the seed.
      marks: Array.from({ length: 7 }, () => ({
        a: rand() * Math.PI * 2,
        r: rand() * 0.62,
        s: 3 + rand() * 7,
      })),
    };
  });

  // Two asteroid belts crossing the lanes between the sites.
  const asteroids = [];
  const belts = [
    { x: 1900, y: 1050, rx: 620, ry: 260 },
    { x: 2900, y: 2050, rx: 700, ry: 240 },
  ];
  for (const belt of belts) {
    for (let i = 0; i < ASTEROIDS.count / 2; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const rock = pointIn(rand, -1, -1, 2, 2, 0);
      asteroids.push({
        x: belt.x + Math.cos(a) * r * belt.rx + rock.x * 40,
        y: belt.y + Math.sin(a) * r * belt.ry + rock.y * 40,
        radius: rollInt(rand, ASTEROIDS.minRadius, ASTEROIDS.maxRadius),
        vx: (rand() - 0.5) * ASTEROIDS.maxSpeed * 2,
        vy: (rand() - 0.5) * ASTEROIDS.maxSpeed * 2,
        rot: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 0.6,
        verts: Array.from({ length: 8 }, (_, k) => {
          const ang = (k / 8) * Math.PI * 2;
          return { a: ang, r: 0.72 + rand() * 0.28 };
        }),
      });
    }
  }

  // The background starfield: three parallax layers, far to near.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [150, 90, 45][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rand() * SECTOR_W,
        y: rand() * SECTOR_H,
        layer,
        size: layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4,
        tw: rand() * Math.PI * 2,
        warm: rand() < 0.22,
      });
    }
  }

  // Nebula blobs for depth behind the playfield.
  const nebulae = Array.from({ length: 9 }, () => ({
    ...pointIn(rand, 0, 0, SECTOR_W, SECTOR_H, 300),
    r: 320 + rand() * 420,
    hue: Math.floor(rand() * 3),
  }));

  return {
    star: { x: 2300, y: 1600, radius: 150, name: 'EMBER' },
    station: {
      id: 'hearthgate', name: 'HEARTHGATE STATION',
      x: 2300, y: 2850, radius: 46,
    },
    sites,
    asteroids,
    stars,
    nebulae,
  };
}

export { RESOURCE_LABEL };
