import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const BOOTSTRAPPED_ADMIN_EMAIL = 'pathivadajahnavi3000@gmail.com';

let firebaseWebApiKey = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { apiKey?: string };
  firebaseWebApiKey = cfg.apiKey || '';
} catch {
  firebaseWebApiKey = '';
}

// Ephemeral HMAC signing key if SESSION_SECRET is not injected
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// First-run in-memory scrypt admin passcode hash (overridden whenever process.env.ADMIN_PASSCODE is set)
let claimedAdminHash: { salt: string; hash: string } | null = null;

async function verifyFirebaseAdminIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  if (!idToken || !firebaseWebApiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email || !u.emailVerified) return null;
    if (u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) return null;
    return { uid: u.localId, email: u.email };
  } catch {
    return null;
  }
}

function hashPasscode(passcode: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPasscodeMatch(passcode: string, record: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(passcode, record.salt, 64).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(record.hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signAdminToken(email: string, uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      uid,
      iat: Date.now(),
      exp: Date.now() + 8 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { email: string; uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      uid: string;
      exp: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return { email: decoded.email, uid: decoded.uid };
  } catch {
    return null;
  }
}

function requireAdminBearer(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin session token required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const claims = verifyAdminToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  (req as Request & { adminClaims?: { email: string; uid: string } }).adminClaims = claims;
  next();
}

function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const VIZAG_LOCALITIES_SET = new Set([
  'MVP Colony',
  'Dwaraka Nagar',
  'Maddilapalem',
  'Seethammadhara',
  'Siripuram',
  'Beach Road / RK Beach',
  'Jagadamba Junction',
  'Gajuwaka',
  'NAD Kotha Road',
  'Madhurawada',
  'Rushikonda',
  'Bheemili',
  'Pendurthi',
  'Simhachalam',
  'Gopalapatnam',
  'Akkayyapalem',
  'Waltair Uplands',
  'Kancharapalem',
  'Kurmannapalem',
  'Scindia / Malkapuram',
  'Lawsons Bay Colony',
  'Pedawaltair',
  'Suryabagh',
  'Ukkunagaram (Steel Plant)',
  'Anakapalle (Vizag Metro)',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, city: 'Visakhapatnam', service: 'AI powered Food Distributed system for Zero Hunger' });
  });

  // Admin passcode status & bootstrap (never exposes passcode or secret)
  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    res.json({
      passcodeConfigured: envPasscode.length > 0 || claimedAdminHash !== null,
      usesEnvPasscode: envPasscode.length > 0,
    });
  });

  app.post('/api/admin/direct-google-unlock', async (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({ error: 'ADMIN_PASSCODE is configured; please enter the server passcode.' });
      return;
    }
    const { idToken } = req.body as { idToken?: string };
    const verified = await verifyFirebaseAdminIdToken(idToken || '');
    if (!verified) {
      res.status(403).json({
        error: 'Verified Google Sign-In with the authorized administrator account is required.',
      });
      return;
    }
    const token = signAdminToken(verified.email, verified.uid);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/reset-passcode', async (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({ error: 'Admin passcode is managed via ADMIN_PASSCODE environment secret.' });
      return;
    }
    const { idToken } = req.body as { idToken?: string };
    const verified = await verifyFirebaseAdminIdToken(idToken || '');
    if (!verified) {
      res.status(403).json({ error: 'Verified administrator Google Sign-In required.' });
      return;
    }
    claimedAdminHash = null;
    res.json({ ok: true });
  });

  app.post('/api/admin/setup-passcode', async (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({ error: 'Admin passcode is already managed via environment secret.' });
      return;
    }
    if (claimedAdminHash !== null) {
      res.status(409).json({ error: 'Admin passcode has already been claimed.' });
      return;
    }
    const { passcode, idToken } = req.body as { passcode?: string; idToken?: string };
    if (!passcode || typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.length > 64) {
      res.status(400).json({ error: 'Passcode must be between 6 and 64 characters.' });
      return;
    }
    const verified = await verifyFirebaseAdminIdToken(idToken || '');
    if (!verified) {
      res.status(403).json({ error: 'Verified administrator Google identity required.' });
      return;
    }
    claimedAdminHash = hashPasscode(passcode.trim());
    const token = signAdminToken(verified.email, verified.uid);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/verify-passcode', async (req, res) => {
    const { passcode, idToken } = req.body as { passcode?: string; idToken?: string };
    if (!passcode || typeof passcode !== 'string') {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const verified = await verifyFirebaseAdminIdToken(idToken || '');
    if (!verified) {
      res.status(403).json({ error: 'Verified administrator Google identity required.' });
      return;
    }
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      const a = Buffer.from(passcode.trim());
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid admin passcode.' });
        return;
      }
      const token = signAdminToken(verified.email, verified.uid);
      res.json({ ok: true, token });
      return;
    }

    if (!claimedAdminHash) {
      res.status(412).json({ error: 'Admin passcode has not been set up yet.' });
      return;
    }
    if (!verifyPasscodeMatch(passcode.trim(), claimedAdminHash)) {
      res.status(403).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const token = signAdminToken(verified.email, verified.uid);
    res.json({ ok: true, token });
  });

  app.get('/api/admin/verify-session', requireAdminBearer, (req, res) => {
    const adminClaims = (req as Request & { adminClaims?: { email: string; uid: string } }).adminClaims;
    res.json({ ok: true, admin: adminClaims });
  });

  // Server-side cumulative reward & streak validation engine
  app.post('/api/rewards/calculate', (req, res) => {
    const {
      previousTotalMeals,
      addedMeals,
      awardedMilestones,
      previousPoints,
      currentStreak,
      longestStreak,
      lastDonationDate,
      activeDates,
      donationStatus,
      rewardsProcessed,
      todayDate,
    } = req.body as {
      previousTotalMeals: number;
      addedMeals: number;
      awardedMilestones: string[];
      previousPoints: number;
      currentStreak: number;
      longestStreak: number;
      lastDonationDate: string;
      activeDates: string[];
      donationStatus: string;
      rewardsProcessed: boolean;
      todayDate?: string;
    };

    if (donationStatus !== 'Distributed') {
      res.status(400).json({ error: 'Rewards are only granted for verified Distributed donations.' });
      return;
    }
    if (rewardsProcessed) {
      res.status(409).json({ error: 'Rewards have already been awarded for this donation.' });
      return;
    }
    if (typeof addedMeals !== 'number' || addedMeals <= 0 || addedMeals > 50000) {
      res.status(400).json({ error: 'Invalid meal quantity.' });
      return;
    }

    const prevMeals = Math.max(0, Number(previousTotalMeals) || 0);
    const newTotalMeals = prevMeals + addedMeals;
    const existingSet = new Set(Array.isArray(awardedMilestones) ? awardedMilestones : []);
    const newlyAwardedMilestones: string[] = [];
    let addedPoints = 0;

    // Exact cumulative milestones awarded strictly once:
    // 5 meals = +50 pts, 20 meals = +200 pts, 50 meals = +500 pts, and every +50 meals thereafter = +500 pts
    const baseMilestones: Array<{ key: string; meals: number; pts: number }> = [
      { key: 'm_5', meals: 5, pts: 50 },
      { key: 'm_20', meals: 20, pts: 200 },
      { key: 'm_50', meals: 50, pts: 500 },
    ];
    for (const m of baseMilestones) {
      if (newTotalMeals >= m.meals && !existingSet.has(m.key)) {
        existingSet.add(m.key);
        newlyAwardedMilestones.push(m.key);
        addedPoints += m.pts;
      }
    }
    // Cumulative 50-meal tiers above 50 (e.g. 100, 150, 200...) so users can also reach 1000+ points legitimately
    for (let threshold = 100; threshold <= Math.min(newTotalMeals, 2000); threshold += 50) {
      const key = `m_${threshold}`;
      if (newTotalMeals >= threshold && !existingSet.has(key)) {
        existingSet.add(key);
        newlyAwardedMilestones.push(key);
        addedPoints += 500;
      }
    }

    const newPoints = (Number(previousPoints) || 0) + addedPoints;

    // Consecutive-day streak calculation (IST date YYYY-MM-DD)
    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayStr =
      todayDate && /^\d{4}-\d{2}-\d{2}$/.test(todayDate)
        ? todayDate
        : istNow.toISOString().slice(0, 10);

    const datesSet = new Set(Array.isArray(activeDates) ? activeDates.slice(-360) : []);
    let nextStreak = Number(currentStreak) || 0;

    if (lastDonationDate === todayStr) {
      // Same day donation preserves current streak (at least 1)
      nextStreak = Math.max(1, nextStreak);
    } else if (lastDonationDate) {
      const prevMs = Date.parse(`${lastDonationDate}T00:00:00Z`);
      const currMs = Date.parse(`${todayStr}T00:00:00Z`);
      const diffDays = Math.round((currMs - prevMs) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        nextStreak = nextStreak + 1;
      } else {
        nextStreak = 1;
      }
    } else {
      nextStreak = 1;
    }

    datesSet.add(todayStr);
    const nextLongest = Math.max(Number(longestStreak) || 0, nextStreak);

    // Badge unlocks
    const unlockedBadges: Array<{ key: string; name: string; description: string }> = [
      {
        key: 'first_donation',
        name: 'First Donation',
        description: 'Completed your first verified food rescue in Visakhapatnam.',
      },
    ];
    if (newTotalMeals >= 20) {
      unlockedBadges.push({
        key: 'hunger_fighter',
        name: 'Hunger Fighter',
        description: 'Reached 20+ verified meals distributed to local communities.',
      });
    }
    if (newTotalMeals >= 50) {
      unlockedBadges.push({
        key: 'food_hero',
        name: 'Food Hero',
        description: 'Reached 50+ verified meals distributed across Visakhapatnam.',
      });
    }
    if (newPoints >= 1000) {
      unlockedBadges.push({
        key: 'points_1000',
        name: '1000+ Badge',
        description: 'Accumulated 1,000+ AI powered Food Distributed system for Zero Hunger impact points from verified rescues.',
      });
    }

    res.json({
      newTotalMeals,
      addedPoints,
      newPoints,
      awardedMilestones: Array.from(existingSet).slice(0, 50),
      newlyAwardedMilestones,
      currentStreak: nextStreak,
      longestStreak: nextLongest,
      lastDonationDate: todayStr,
      activeDates: Array.from(datesSet).sort().slice(-366),
      unlockedBadges,
    });
  });

  // AI Smart NGO Matching (Server-side Gemini API)
  app.post('/api/ai/match-ngos', async (req, res) => {
    try {
      const { donation, ngos } = req.body as {
        donation: {
          foodName: string;
          category: string;
          servings: number;
          expiresAt: string;
          preparedAt: string;
          locality: string;
          locationSource: string;
          verifiedLat?: number;
          verifiedLng?: number;
        };
        ngos: Array<{
          uid: string;
          organizationName: string;
          locality: string;
          capacityMealsPerDay: number;
          acceptedCategories: string[];
          vehicleAvailable: boolean;
          verificationStatus: string;
          locationSource: string;
          verifiedLat?: number;
          verifiedLng?: number;
        }>;
      };

      if (!donation || !VIZAG_LOCALITIES_SET.has(donation.locality)) {
        res.status(400).json({ error: 'Donation must specify a valid Visakhapatnam locality.' });
        return;
      }

      const verifiedNgos = (Array.isArray(ngos) ? ngos : []).filter(
        (n) => n.verificationStatus === 'verified'
      );

      if (verifiedNgos.length === 0) {
        res.json({
          recommendations: [],
          summary:
            'No verified Visakhapatnam NGOs are currently registered in the network. Once an Admin verifies NGO partners, AI matching will rank them here.',
          safetyReminder:
            'Mandatory Safety Check: AI never assesses food safety from photos. Donors and NGOs must inspect temperature, packaging, preparation time, and expiry timestamp in person before distribution.',
        });
        return;
      }

      const enrichedNgos = verifiedNgos.map((ngo) => {
        let distanceLabel = ngo.locality === donation.locality ? `Same locality (${ngo.locality})` : `Visakhapatnam (${ngo.locality})`;
        if (
          donation.locationSource === 'google_places_verified' &&
          ngo.locationSource === 'google_places_verified' &&
          typeof donation.verifiedLat === 'number' &&
          typeof donation.verifiedLng === 'number' &&
          typeof ngo.verifiedLat === 'number' &&
          typeof ngo.verifiedLng === 'number'
        ) {
          const km = haversineKm(donation.verifiedLat, donation.verifiedLng, ngo.verifiedLat, ngo.verifiedLng);
          distanceLabel = `${km.toFixed(1)} km (Map Verified)`;
        }
        return { ...ngo, distanceLabel };
      });

      const ai = getGenAI();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are the Visakhapatnam Food Rescue Dispatch AI for AI powered Food Distributed system for Zero Hunger.
Analyze this surplus food donation and rank up to 3 best-fit VERIFIED NGOs in Visakhapatnam.

Donation:
- Food: ${donation.foodName} (${donation.category})
- Servings: ${donation.servings} meals
- Locality: ${donation.locality}, Visakhapatnam
- Prepared at: ${donation.preparedAt}
- Expires at: ${donation.expiresAt}
- Location Source: ${donation.locationSource}

Verified Visakhapatnam NGOs:
${JSON.stringify(
  enrichedNgos.map((n) => ({
    ngoId: n.uid,
    organizationName: n.organizationName,
    locality: n.locality,
    distanceLabel: n.distanceLabel,
    capacityMealsPerDay: n.capacityMealsPerDay,
    acceptedCategories: n.acceptedCategories,
    vehicleAvailable: n.vehicleAvailable,
  })),
  null,
  2
)}

Rules:
1. Only recommend NGOs from the provided list using exact ngoId and distanceLabel.
2. Prioritize expiry urgency, category fit, capacity vs servings, vehicle availability, and proximity within Visakhapatnam.
3. Never claim food is safe to eat based on any photo; state that human verification of prep/expiry/handling is mandatory.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    ngoId: { type: Type.STRING },
                    organizationName: { type: Type.STRING },
                    locality: { type: Type.STRING },
                    matchScore: { type: Type.INTEGER },
                    distanceLabel: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    urgencyLevel: { type: Type.STRING },
                  },
                  required: ['ngoId', 'organizationName', 'locality', 'matchScore', 'distanceLabel', 'reason', 'urgencyLevel'],
                },
              },
              summary: { type: Type.STRING },
              safetyReminder: { type: Type.STRING },
            },
            required: ['recommendations', 'summary', 'safetyReminder'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI matching failed.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Food Donation Insights for Admin & Organizers
  app.post('/api/ai/donation-insights', async (req, res) => {
    try {
      const { donations } = req.body as {
        donations: Array<{
          locality: string;
          category: string;
          servings: number;
          status: string;
          donorRole: string;
          expiresAt: string;
        }>;
      };

      if (!Array.isArray(donations) || donations.length === 0) {
        res.json({
          headline: 'Awaiting initial Visakhapatnam surplus food donations.',
          topLocalities: [],
          peakPatterns: 'No donation records logged yet. Insights will populate automatically once donors submit food listings.',
          recommendations: [
            'Verify registered NGOs in key corridors such as MVP Colony, Dwaraka Nagar, and Gajuwaka.',
            'Encourage restaurants to post late-evening surplus before kitchen closing.',
          ],
          safetyComplianceNote:
            'Food safety relies on verified preparation/expiry timestamps and physical inspection upon NGO pickup.',
        });
        return;
      }

      const ai = getGenAI();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze these real Visakhapatnam food donation records and produce concise, factual distribution insights. Do NOT invent numbers outside the provided records.

Records:
${JSON.stringify(donations.slice(0, 100))}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              topLocalities: { type: Type.ARRAY, items: { type: Type.STRING } },
              peakPatterns: { type: Type.STRING },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              safetyComplianceNote: { type: Type.STRING },
            },
            required: ['headline', 'topLocalities', 'peakPatterns', 'recommendations', 'safetyComplianceNote'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI insights generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Smart Notification Copy Generator
  app.post('/api/ai/smart-notification', async (req, res) => {
    try {
      const { eventType, foodName, locality, servings, actorName } = req.body as {
        eventType: string;
        foodName: string;
        locality: string;
        servings: number;
        actorName: string;
      };

      const ai = getGenAI();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a crisp 1-sentence notification title and 1-sentence message for a Visakhapatnam food rescue event.
Event: ${eventType}
Food: ${foodName} (${servings} servings)
Locality: ${locality}, Visakhapatnam
Partner: ${actorName}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ['title', 'message'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Notification generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI powered Food Distributed system for Zero Hunger server listening on http://localhost:${PORT}`);
  });
}

void startServer();
