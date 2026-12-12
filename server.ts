import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-enforced platform booking fee (₹5 per online booking)
const PLATFORM_BOOKING_FEE_INR = 5;
const WASDO_UPI_NUMBER = process.env.WASDO_UPI_NUMBER || '8248014569';
const WASDO_UPI_ID = process.env.WASDO_UPI_ID || `${WASDO_UPI_NUMBER}@ptyes`;

const RAZORPAY_ACCOUNT_ID_PATTERN = /^acc_[A-Za-z0-9]{10,24}$/;
const RAZORPAY_ID_PATTERN = /^[A-Za-z0-9_]{8,64}$/;
const HEX_64_PATTERN = /^[a-f0-9]{64}$/i;

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Public payment config (never leaks RAZORPAY_KEY_SECRET)
  app.get('/api/payments/config', (_req, res) => {
    const creds = getRazorpayCredentials();
    res.json({
      razorpayEnabled: Boolean(creds),
      keyId: creds ? creds.keyId : null,
      bookingFeeInr: PLATFORM_BOOKING_FEE_INR,
      wasdoUpiNumber: WASDO_UPI_NUMBER,
      wasdoUpiId: WASDO_UPI_ID,
    });
  });

  // Create a real Razorpay Order (with optional Razorpay Route split transfer to cafe)
  app.post('/api/payments/create-order', async (req, res) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        error:
          'Razorpay API credentials are not configured on the server. Use Direct UPI checkout or add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const cafeAmountInr = Number(body?.cafeAmountInr);
    const paymentOption =
      body?.paymentOption === 'pay_at_cafe' ? 'pay_at_cafe' : 'pay_now';
    const cafeId = typeof body?.cafeId === 'string' ? body.cafeId.trim().slice(0, 64) : '';
    const cafeName =
      typeof body?.cafeName === 'string' ? body.cafeName.trim().slice(0, 80) : 'Gaming Cafe';
    const seats =
      typeof body?.seats === 'string' ? body.seats.trim().slice(0, 80) : 'Station';
    const cafeRazorpayAccountId =
      typeof body?.cafeRazorpayAccountId === 'string'
        ? body.cafeRazorpayAccountId.trim()
        : '';

    if (
      !Number.isFinite(cafeAmountInr) ||
      cafeAmountInr < 1 ||
      cafeAmountInr > 100000
    ) {
      res.status(400).json({ error: 'Invalid cafe booking amount.' });
      return;
    }

    const roundedCafeAmount = Math.round(cafeAmountInr);
    const chargeInr =
      paymentOption === 'pay_at_cafe'
        ? PLATFORM_BOOKING_FEE_INR
        : roundedCafeAmount + PLATFORM_BOOKING_FEE_INR;
    const totalPaise = chargeInr * 100;
    const cafePaise = roundedCafeAmount * 100;

    const receipt = `wsd_${Date.now().toString(36)}_${crypto
      .randomBytes(3)
      .toString('hex')}`;

    const orderPayload: Record<string, unknown> = {
      amount: totalPaise,
      currency: 'INR',
      receipt,
      notes: {
        cafeId,
        cafeName,
        seats,
        paymentOption,
        cafeAmountInr: String(roundedCafeAmount),
        cafeBalanceDueInr:
          paymentOption === 'pay_at_cafe' ? String(roundedCafeAmount) : '0',
        wasdoBookingFeeInr: String(PLATFORM_BOOKING_FEE_INR),
        wasdoUpiNumber: WASDO_UPI_NUMBER,
      },
    };

    // Only attach Razorpay Route transfer when collecting full amount online
    if (
      paymentOption === 'pay_now' &&
      cafeRazorpayAccountId &&
      RAZORPAY_ACCOUNT_ID_PATTERN.test(cafeRazorpayAccountId)
    ) {
      orderPayload.transfers = [
        {
          account: cafeRazorpayAccountId,
          amount: cafePaise,
          currency: 'INR',
          notes: {
            cafeId,
            seats,
            purpose: 'Wasdo gaming cafe station & snack payout',
          },
          on_hold: false,
        },
      ];
    }

    try {
      const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString(
        'base64'
      );
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(orderPayload),
      });

      const data = (await rzpResponse.json()) as Record<string, unknown>;
      if (!rzpResponse.ok || typeof data.id !== 'string') {
        res.status(502).json({
          error:
            (data?.error as { description?: string } | undefined)?.description ||
            'Razorpay could not create the payment order.',
        });
        return;
      }

      res.json({
        orderId: data.id,
        amountPaise: totalPaise,
        currency: 'INR',
        cafeAmountInr: roundedCafeAmount,
        bookingFeeInr: PLATFORM_BOOKING_FEE_INR,
        totalInr: chargeInr,
        routeSplitApplied: Boolean(orderPayload.transfers),
        keyId: creds.keyId,
      });
    } catch {
      res.status(502).json({
        error: 'Unable to reach Razorpay Orders API right now. Please try again.',
      });
    }
  });

  // Verify Razorpay payment signature server-side with constant-time HMAC-SHA256
  app.post('/api/payments/verify', (req, res) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({ error: 'Razorpay is not configured on the server.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const orderId =
      typeof body?.razorpay_order_id === 'string'
        ? body.razorpay_order_id.trim()
        : '';
    const paymentId =
      typeof body?.razorpay_payment_id === 'string'
        ? body.razorpay_payment_id.trim()
        : '';
    const signature =
      typeof body?.razorpay_signature === 'string'
        ? body.razorpay_signature.trim()
        : '';

    if (
      !RAZORPAY_ID_PATTERN.test(orderId) ||
      !RAZORPAY_ID_PATTERN.test(paymentId) ||
      !HEX_64_PATTERN.test(signature)
    ) {
      res.status(400).json({ error: 'Invalid Razorpay verification payload.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const providedBuf = Buffer.from(signature.toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    res.json({
      verified: true,
      orderId,
      paymentId,
    });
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
