import { ApiError } from './api.js';
import { DEFAULT_CATEGORIES, DEFAULT_STATUSES } from './utils.js';

const DEMO_DB_KEY = 'pulsecrm_demo_db_v1';
const ACCESS_KEY = 'pulsecrm_access_token';
const REFRESH_KEY = 'pulsecrm_refresh_token';

const ADJECTIVES = [
  'Harborview',
  'Maple Street',
  'Cedar Ridge',
  'Brightside',
  'Cornerstone',
  'Silver Pine',
  'Oakwood',
  'Suncrest',
  'Riverbend',
  'Northgate',
  'Bluebird',
  'Meadowbrook',
  'Copper Lantern',
  'Greenleaf',
  'Beacon Hill',
  'Parkside',
  'Linden',
  'Redwood',
  'Westbrook',
  'Starlight',
];

const NOUNS_BY_CATEGORY = {
  'Bakery & Cafe': ['Bakehouse', 'Roastery', 'Bistro', 'Pastry Shop', 'Coffee Bar'],
  'Dental Clinic': ['Dental Care', 'Family Dentistry', 'Smile Studio', 'Dental Group'],
  'Fitness Studio': ['Movement Lab', 'Pilates Co', 'Strength Gym', 'Cycle Studio'],
  'Auto Repair': ['Garage', 'Motors', 'Tire & Brake', 'Auto Works'],
  'Hair Salon': ['Salon', 'Hair Lounge', 'Barber Co', 'Style Loft'],
  Bookstore: ['Books', 'Bookshop', 'Reading Room', 'Paper & Ink'],
  'Plumbing & HVAC': ['Comfort Air', 'Plumbing Co', 'Mechanical', 'Home Climate'],
  Florist: ['Botanicals', 'Flower Shop', 'Petal Studio', 'Blooms'],
};

const CITIES = [
  'Portland, OR',
  'Austin, TX',
  'Denver, CO',
  'Raleigh, NC',
  'Columbus, OH',
  'Madison, WI',
  'Boise, ID',
  'Burlington, VT',
];

const STATUS_WEIGHTS = [24, 28, 18, 14, 10, 6];

const VALUE_RANGE_BY_CATEGORY = {
  'Bakery & Cafe': [1200, 3200],
  'Dental Clinic': [3800, 8500],
  'Fitness Studio': [2400, 5600],
  'Auto Repair': [2600, 6200],
  'Hair Salon': [1500, 3800],
  Bookstore: [1100, 2900],
  'Plumbing & HVAC': [4200, 9500],
  Florist: [1300, 3400],
};

const NOTE_TEMPLATES = [
  'Sent introductory audit email to demo contact inbox.',
  'Left brief voicemail after website speed check.',
  'Replied asking for sample landing page timeline.',
  'Booked discovery call for next Tuesday morning.',
  'Comparing monthly maintenance vs. one-time rebuild.',
  'Interested in online booking flow and mobile polish.',
  'Signed starter redesign package (fake demo deal).',
  'Paused outreach for next quarter budget review.',
];

let fallbackDemoActive = false;

export function isHostedDemoHost() {
  if (import.meta.env.VITE_API_URL) return false;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host !== 'localhost' && host !== '127.0.0.1';
}

export function isDemoModeActive() {
  return isHostedDemoHost() || fallbackDemoActive;
}

export function activateFallbackDemoMode() {
  fallbackDemoActive = true;
}

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeightedStatus(rand) {
  const total = STATUS_WEIGHTS.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < DEFAULT_STATUSES.length; i += 1) {
    r -= STATUS_WEIGHTS[i];
    if (r <= 0) return DEFAULT_STATUSES[i];
  }
  return DEFAULT_STATUSES[0];
}

function buildSeededLeads(ownerId, count, seed, startId, daysBack = 180) {
  const rand = createRng(seed);
  const now = Date.now();
  const leads = [];

  for (let i = 0; i < count; i += 1) {
    let category = DEFAULT_CATEGORIES[i % DEFAULT_CATEGORIES.length];
    if (rand() < 0.45) {
      category = DEFAULT_CATEGORIES[Math.floor(rand() * DEFAULT_CATEGORIES.length)];
    }
    const adjective = ADJECTIVES[Math.floor(rand() * ADJECTIVES.length)];
    const nouns = NOUNS_BY_CATEGORY[category];
    const noun = nouns[Math.floor(rand() * nouns.length)];
    const suffix = i >= ADJECTIVES.length * 2 ? ` #${(i % 7) + 1}` : '';
    const businessName = `${adjective} ${noun}${suffix}`;
    const city = CITIES[Math.floor(rand() * CITIES.length)];
    const status = pickWeightedStatus(rand);

    const [low, high] = VALUE_RANGE_BY_CATEGORY[category];
    const minSteps = Math.floor(low / 50);
    const maxSteps = Math.floor(high / 50);
    const dealValue = (minSteps + Math.floor(rand() * (maxSteps - minSteps + 1))) * 50;

    // Slightly denser recent activity so 30d/90d/180d charts look lively.
    const u = rand() ** 0.72;
    const dayOffset = Math.floor(u * (daysBack - 1));
    const hourOffset = Math.floor(rand() * 14) + 8;
    const minuteOffset = Math.floor(rand() * 60);
    const createdMs =
      now - dayOffset * 86400000 - hourOffset * 3600000 - minuteOffset * 60000;
    const createdIso = new Date(createdMs).toISOString();

    const note = NOTE_TEMPLATES[Math.floor(rand() * NOTE_TEMPLATES.length)];

    leads.push({
      id: startId + i,
      owner_id: ownerId,
      business_name: businessName,
      category,
      city,
      status,
      deal_value_usd: dealValue,
      notes: note,
      created_at: createdIso,
      updated_at: createdIso,
    });
  }

  return leads;
}

function createInitialDb() {
  const nowIso = new Date().toISOString();
  const users = [
    {
      id: 1,
      name: 'Jordan Rivera (Demo)',
      email: 'demo@example.com',
      password: 'DemoPass123!',
      created_at: nowIso,
    },
    {
      id: 2,
      name: 'Alex Morgan (Sample)',
      email: 'alex@example.com',
      password: 'AlexPass123!',
      created_at: nowIso,
    },
  ];

  const demoLeads = buildSeededLeads(1, 180, 4201, 1, 180);
  const alexLeads = buildSeededLeads(2, 24, 9007, 181, 120);

  return {
    users,
    leads: [...demoLeads, ...alexLeads],
    nextUserId: 3,
    nextLeadId: 205,
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.leads)) {
        return parsed;
      }
    }
  } catch {
    // Re-seed if storage was corrupted.
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db) {
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
}

function makeTokens(user) {
  const stamp = Date.now();
  return {
    access_token: `demo-access:${user.id}:${stamp}`,
    refresh_token: `demo-refresh:${user.id}:${stamp}`,
    token_type: 'bearer',
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.created_at,
    },
  };
}

function resolveUserFromToken(db, expectedPrefix = 'demo-access:') {
  const token =
    expectedPrefix === 'demo-refresh:'
      ? localStorage.getItem(REFRESH_KEY)
      : localStorage.getItem(ACCESS_KEY);

  if (!token || !token.startsWith(expectedPrefix)) {
    throw new ApiError('Not authenticated.', 401);
  }
  const parts = token.split(':');
  const userId = Number(parts[1]);
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    throw new ApiError('Session expired. Please sign in again.', 401);
  }
  return user;
}

function formatUtcDay(dateObj) {
  return dateObj.toISOString().slice(0, 10);
}

function getMondayIso(dayStr) {
  const d = new Date(`${dayStr}T00:00:00Z`);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diffToMon);
  return d.toISOString().slice(0, 10);
}

function parseBody(options) {
  if (!options?.body) return {};
  if (typeof options.body === 'string') {
    return JSON.parse(options.body);
  }
  return options.body;
}

export async function demoRequest(path, options = {}, { auth = true } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryString = ''] = path.split('?');
  const params = new URLSearchParams(queryString);
  const db = loadDb();

  // Public endpoints
  if (pathname === '/meta' && method === 'GET') {
    return {
      categories: DEFAULT_CATEGORIES,
      statuses: DEFAULT_STATUSES,
    };
  }

  if (pathname === '/auth/register' && method === 'POST') {
    const body = parseBody(options);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name) throw new ApiError('Name is required.', 422);
    if (!email || !email.includes('@')) throw new ApiError('Valid email is required.', 422);
    if (password.length < 8) {
      throw new ApiError('Password must be at least 8 characters.', 422);
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError('An account with this email already exists.', 409);
    }

    const user = {
      id: db.nextUserId,
      name,
      email,
      password,
      created_at: new Date().toISOString(),
    };
    db.nextUserId += 1;
    db.users.push(user);
    saveDb(db);
    return makeTokens(user);
  }

  if (pathname === '/auth/login' && method === 'POST') {
    const body = parseBody(options);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email && u.password === password
    );
    if (!user) {
      throw new ApiError('Incorrect email or password.', 401);
    }
    return makeTokens(user);
  }

  if (pathname === '/auth/refresh' && method === 'POST') {
    const user = resolveUserFromToken(db, 'demo-refresh:');
    return makeTokens(user);
  }

  // Protected endpoints
  const currentUser = auth ? resolveUserFromToken(db, 'demo-access:') : null;

  if (pathname === '/auth/me' && method === 'GET') {
    return {
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      created_at: currentUser.created_at,
    };
  }

  const ownedLeads = db.leads.filter((l) => l.owner_id === currentUser.id);

  // /stats/overview
  if (pathname === '/stats/overview' && method === 'GET') {
    const total_leads = ownedLeads.length;
    let won_count = 0;
    let lost_count = 0;
    let active_count = 0;
    let total_pipeline_value = 0;
    let won_value = 0;

    for (const l of ownedLeads) {
      const val = Number(l.deal_value_usd) || 0;
      if (l.status === 'won') {
        won_count += 1;
        won_value += val;
      } else if (l.status === 'lost') {
        lost_count += 1;
      } else {
        active_count += 1;
      }
      if (l.status !== 'lost') {
        total_pipeline_value += val;
      }
    }

    const win_rate_pct =
      total_leads > 0 ? Math.round((won_count / total_leads) * 1000) / 10 : 0;

    return {
      total_leads,
      won_count,
      lost_count,
      active_count,
      win_rate_pct,
      total_pipeline_value: Math.round(total_pipeline_value * 100) / 100,
      won_value: Math.round(won_value * 100) / 100,
    };
  }

  // /stats/trend
  if (pathname === '/stats/trend' && method === 'GET') {
    const days = Math.min(365, Math.max(7, Number(params.get('days')) || 90));
    const bucket = params.get('bucket') === 'week' ? 'week' : 'day';
    const cutoffMs = Date.now() - days * 86400000;

    const grouped = new Map();
    for (const l of ownedLeads) {
      const createdMs = new Date(l.created_at).getTime();
      if (Number.isNaN(createdMs) || createdMs < cutoffMs) continue;
      const dayKey = formatUtcDay(new Date(createdMs));
      const key = bucket === 'week' ? getMondayIso(dayKey) : dayKey;

      const entry = grouped.get(key) || {
        date: key,
        count: 0,
        won_count: 0,
        deal_value_usd: 0,
      };
      entry.count += 1;
      if (l.status === 'won') entry.won_count += 1;
      entry.deal_value_usd += Number(l.deal_value_usd) || 0;
      grouped.set(key, entry);
    }

    const points = Array.from(grouped.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => ({
        ...p,
        deal_value_usd: Math.round(p.deal_value_usd * 100) / 100,
      }));

    return { days, bucket, points };
  }

  // /stats/by-category
  if (pathname === '/stats/by-category' && method === 'GET') {
    const map = new Map();
    for (const l of ownedLeads) {
      const entry = map.get(l.category) || {
        category: l.category,
        count: 0,
        won_count: 0,
        total_value_usd: 0,
        won_value_usd: 0,
      };
      const val = Number(l.deal_value_usd) || 0;
      entry.count += 1;
      entry.total_value_usd += val;
      if (l.status === 'won') {
        entry.won_count += 1;
        entry.won_value_usd += val;
      }
      map.set(l.category, entry);
    }

    return Array.from(map.values())
      .map((c) => ({
        ...c,
        total_value_usd: Math.round(c.total_value_usd * 100) / 100,
        won_value_usd: Math.round(c.won_value_usd * 100) / 100,
      }))
      .sort(
        (a, b) =>
          b.total_value_usd - a.total_value_usd ||
          a.category.localeCompare(b.category)
      );
  }

  // /stats/by-status
  if (pathname === '/stats/by-status' && method === 'GET') {
    const map = new Map();
    for (const st of DEFAULT_STATUSES) {
      map.set(st, { status: st, count: 0, total_value_usd: 0 });
    }
    for (const l of ownedLeads) {
      const entry = map.get(l.status) || {
        status: l.status,
        count: 0,
        total_value_usd: 0,
      };
      entry.count += 1;
      entry.total_value_usd += Number(l.deal_value_usd) || 0;
      map.set(l.status, entry);
    }

    return DEFAULT_STATUSES.map((st) => {
      const entry = map.get(st);
      return {
        status: entry.status,
        count: entry.count,
        total_value_usd: Math.round(entry.total_value_usd * 100) / 100,
      };
    });
  }

  // /leads list & create
  if (pathname === '/leads' && method === 'GET') {
    const limit = Math.min(100, Math.max(1, Number(params.get('limit')) || 12));
    const offset = Math.max(0, Number(params.get('offset')) || 0);
    const search = (params.get('search') || '').trim().toLowerCase();
    const status = (params.get('status') || '').trim().toLowerCase();
    const category = (params.get('category') || '').trim();

    let filtered = ownedLeads.slice();
    if (status) {
      filtered = filtered.filter((l) => l.status === status);
    }
    if (category) {
      filtered = filtered.filter((l) => l.category === category);
    }
    if (search) {
      filtered = filtered.filter(
        (l) =>
          l.business_name.toLowerCase().includes(search) ||
          l.city.toLowerCase().includes(search) ||
          l.category.toLowerCase().includes(search) ||
          (l.notes || '').toLowerCase().includes(search)
      );
    }

    filtered.sort((a, b) => {
      const cmp = b.created_at.localeCompare(a.created_at);
      return cmp !== 0 ? cmp : b.id - a.id;
    });

    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length,
      limit,
      offset,
    };
  }

  if (pathname === '/leads' && method === 'POST') {
    const body = parseBody(options);
    const nowIso = new Date().toISOString();
    const newLead = {
      id: db.nextLeadId,
      owner_id: currentUser.id,
      business_name: String(body.business_name || '').trim(),
      category: String(body.category || DEFAULT_CATEGORIES[0]).trim(),
      city: String(body.city || '').trim(),
      status: String(body.status || 'new').trim(),
      deal_value_usd: Number(body.deal_value_usd) || 0,
      notes: String(body.notes || '').trim(),
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.nextLeadId += 1;
    db.leads.push(newLead);
    saveDb(db);
    return newLead;
  }

  // /leads/:id
  const leadMatch = pathname.match(/^\/leads\/(\d+)$/);
  if (leadMatch) {
    const leadId = Number(leadMatch[1]);
    const idx = db.leads.findIndex(
      (l) => l.id === leadId && l.owner_id === currentUser.id
    );
    if (idx === -1) {
      throw new ApiError('Lead not found.', 404);
    }

    if (method === 'GET') {
      return db.leads[idx];
    }

    if (method === 'PATCH') {
      const body = parseBody(options);
      const updated = {
        ...db.leads[idx],
        ...body,
        updated_at: new Date().toISOString(),
      };
      if (body.deal_value_usd !== undefined) {
        updated.deal_value_usd = Number(body.deal_value_usd) || 0;
      }
      db.leads[idx] = updated;
      saveDb(db);
      return updated;
    }

    if (method === 'DELETE') {
      db.leads.splice(idx, 1);
      saveDb(db);
      return null;
    }
  }

  throw new ApiError(`Unsupported demo endpoint: ${method} ${pathname}`, 404);
}
