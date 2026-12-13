import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_BOOKING_STATUSES = new Set([
  'confirmed',
  'checked-in',
  'completed',
  'cancelled',
]);
const VALID_SNACK_STATUSES = new Set([
  'none',
  'pending',
  'preparing',
  'delivered',
]);

// Shared file-backed datastore so cafes & bookings sync across browser profiles/devices
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'wasdo-store.json');

interface ServerStoreData {
  cafes: Record<string, unknown>[];
  bookings: Record<string, unknown>[];
}

function loadStoreFromDisk(): ServerStoreData {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { cafes: [], bookings: [] };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStoreData>;
    return {
      cafes: Array.isArray(parsed.cafes) ? parsed.cafes : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    };
  } catch {
    return { cafes: [], bookings: [] };
  }
}

let store: ServerStoreData = loadStoreFromDisk();

function persistStoreToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Could not persist Wasdo store to disk:', err);
  }
}

function sortByCreatedAtDesc(items: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...items].sort((a, b) => {
    const tA = typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() : 0;
    const tB = typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/cafes', (_req, res) => {
    res.json({ cafes: sortByCreatedAtDesc(store.cafes) });
  });

  app.post('/api/cafes', (req, res) => {
    const cafe = req.body as Record<string, unknown>;
    if (
      !cafe ||
      typeof cafe !== 'object' ||
      typeof cafe.id !== 'string' ||
      !cafe.id.trim() ||
      typeof cafe.name !== 'string' ||
      !cafe.name.trim() ||
      typeof cafe.city !== 'string' ||
      !cafe.city.trim() ||
      typeof cafe.area !== 'string' ||
      !cafe.area.trim()
    ) {
      res.status(400).json({ error: 'Invalid cafe payload.' });
      return;
    }

    const cleanId = cafe.id.trim().slice(0, 80);
    const normalizedCafe: Record<string, unknown> = {
      ...cafe,
      id: cleanId,
      name: cafe.name.trim().slice(0, 120),
      city: cafe.city.trim().slice(0, 80),
      area: cafe.area.trim().slice(0, 80),
      ownerEmail:
        typeof cafe.ownerEmail === 'string'
          ? cafe.ownerEmail.trim().toLowerCase()
          : '',
      createdAt:
        typeof cafe.createdAt === 'string'
          ? cafe.createdAt
          : new Date().toISOString(),
    };

    store.cafes = [
      normalizedCafe,
      ...store.cafes.filter((c) => c.id !== cleanId),
    ];
    persistStoreToDisk();

    res.status(201).json({ ok: true, cafe: normalizedCafe });
  });

  app.get('/api/bookings', (_req, res) => {
    res.json({ bookings: sortByCreatedAtDesc(store.bookings) });
  });

  app.post('/api/bookings', (req, res) => {
    const booking = req.body as Record<string, unknown>;
    if (
      !booking ||
      typeof booking !== 'object' ||
      typeof booking.id !== 'string' ||
      !booking.id.trim() ||
      typeof booking.cafeId !== 'string' ||
      !booking.cafeId.trim() ||
      typeof booking.passCode !== 'string' ||
      !booking.passCode.trim()
    ) {
      res.status(400).json({ error: 'Invalid booking payload.' });
      return;
    }

    const cleanId = booking.id.trim().slice(0, 80);
    const normalizedBooking: Record<string, unknown> = {
      ...booking,
      id: cleanId,
      createdAt:
        typeof booking.createdAt === 'string'
          ? booking.createdAt
          : new Date().toISOString(),
    };

    store.bookings = [
      normalizedBooking,
      ...store.bookings.filter((b) => b.id !== cleanId),
    ];
    persistStoreToDisk();

    res.status(201).json({ ok: true, booking: normalizedBooking });
  });

  app.patch('/api/bookings/:id', (req, res) => {
    const bookingId = String(req.params.id || '').trim();
    const patch = req.body as Record<string, unknown>;
    if (!bookingId || !patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Invalid booking update.' });
      return;
    }

    const idx = store.bookings.findIndex((b) => b.id === bookingId);
    if (idx === -1) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const updates: Record<string, unknown> = {};
    if (
      typeof patch.bookingStatus === 'string' &&
      VALID_BOOKING_STATUSES.has(patch.bookingStatus)
    ) {
      updates.bookingStatus = patch.bookingStatus;
    }
    if (
      typeof patch.snackStatus === 'string' &&
      VALID_SNACK_STATUSES.has(patch.snackStatus)
    ) {
      updates.snackStatus = patch.snackStatus;
    }
    if (typeof patch.cafeBalanceSettled === 'boolean') {
      updates.cafeBalanceSettled = patch.cafeBalanceSettled;
    }

    const updatedBooking = { ...store.bookings[idx], ...updates };
    store.bookings[idx] = updatedBooking;
    persistStoreToDisk();

    res.json({ ok: true, booking: updatedBooking });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wasdo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Wasdo server:', err);
  process.exit(1);
});
