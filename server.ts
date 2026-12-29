import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

const app = express();
const db = new PrismaClient();
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? false }));
app.use(express.json({ limit: '1mb' }));

// Basic abuse protection for public intake and order-creation routes.
const publicWriteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } });

app.get('/health', (_req, res) => res.json({ ok: true, service: 'mamakart-api', version: '1.0.0' }));

// Readiness probe: confirms the API can reach PostgreSQL, unlike /health which
// only confirms that the Node process is running.
app.get('/ready', async (_req, res) => {
  try { await db.$queryRaw`SELECT 1`; res.json({ ready: true, database: 'connected' }); }
  catch { res.status(503).json({ ready: false, database: 'unavailable' }); }
});


const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many OTP requests. Try again later.' } });
const tokenSecret = process.env.AUTH_TOKEN_SECRET;
function signToken(payload: { sub: string; role: 'CUSTOMER' | 'SELLER'; exp: number }) {
  if (!tokenSecret || tokenSecret.length < 32) throw new Error('AUTH_TOKEN_SECRET must be configured with at least 32 characters.');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', tokenSecret).update(body).digest('base64url');
  return `${body}.${signature}`;
}
function readToken(token: string) {
  if (!tokenSecret || tokenSecret.length < 32) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = createHmac('sha256', tokenSecret).update(body).digest();
  let actual: Buffer; try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try { const data = JSON.parse(Buffer.from(body, 'base64url').toString()) as { sub: string; role: string; exp: number };
    if (!['CUSTOMER', 'SELLER'].includes(data.role) || data.exp < Math.floor(Date.now() / 1000) || !data.sub) return null;
    return data;
  } catch { return null; }
}
const requireCustomer: express.RequestHandler = (req, res, next) => {
  const header = req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const claims = readToken(token);
  if (!claims || claims.role !== 'CUSTOMER') return res.status(401).json({ error: 'Valid customer login required.' });
  res.locals.customerId = claims.sub; next();
};

// OTP is intentionally development-only until an SMS provider is configured.
app.post('/api/auth/request-otp', authLimiter, async (req, res, next) => {
  try {
    const data = z.object({ phone: z.string().regex(/^[6-9][0-9]{9}$/) }).parse(req.body);
    const devOtpEnabled = process.env.OTP_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production';
    if (!devOtpEnabled) return res.status(503).json({ error: 'SMS OTP provider is not configured. OTP login is unavailable until a provider is connected.' });
    const code = String(randomInt(100000, 1000000));
    const hashSecret = process.env.OTP_HASH_SECRET;
    if (!hashSecret || hashSecret.length < 32) return res.status(503).json({ error: 'OTP_HASH_SECRET is not configured.' });
    const codeHash = createHmac('sha256', hashSecret).update(`${data.phone}:${code}`).digest('hex');
    await db.otpChallenge.updateMany({ where: { phone: data.phone, purpose: 'CUSTOMER', consumedAt: null }, data: { consumedAt: new Date() } });
    await db.otpChallenge.create({ data: { phone: data.phone, purpose: 'CUSTOMER', codeHash, expiresAt: new Date(Date.now() + 5 * 60 * 1000) } });
    // Returned only in explicit non-production development mode; never returned in production.
    res.json({ message: 'Development OTP created. Do not enable OTP_DEV_MODE in production.', devOtp: code, expiresInSeconds: 300 });
  } catch (e) { next(e); }
});
app.post('/api/auth/verify-otp', authLimiter, async (req, res, next) => {
  try {
    const data = z.object({ phone: z.string().regex(/^[6-9][0-9]{9}$/), otp: z.string().regex(/^[0-9]{6}$/), name: z.string().min(2).max(100).optional() }).parse(req.body);
    const challenge = await db.otpChallenge.findFirst({ where: { phone: data.phone, purpose: 'CUSTOMER', consumedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= 5) return res.status(400).json({ error: 'OTP expired or unavailable. Request a new OTP.' });
    const hashSecret = process.env.OTP_HASH_SECRET;
    if (!hashSecret || hashSecret.length < 32) return res.status(503).json({ error: 'OTP verification is not configured.' });
    const submitted = createHmac('sha256', hashSecret).update(`${data.phone}:${data.otp}`).digest();
    const stored = Buffer.from(challenge.codeHash, 'hex');
    if (stored.length !== submitted.length || !timingSafeEqual(stored, submitted)) {
      await db.otpChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      return res.status(400).json({ error: 'Incorrect OTP.' });
    }
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });
    const customer = await db.customer.upsert({ where: { phone: data.phone }, create: { phone: data.phone, name: data.name?.trim() || 'MAMAKART Customer' }, update: data.name ? { name: data.name.trim() } : {} });
    const accessToken = signToken({ sub: customer.id, role: 'CUSTOMER', exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 });
    res.json({ accessToken, tokenType: 'Bearer', expiresInSeconds: 604800, customer: { id: customer.id, name: customer.name, phone: customer.phone, role: 'CUSTOMER' } });
  } catch (e) { next(e); }
});
app.get('/api/me', requireCustomer, async (_req, res, next) => {
  try { const customer = await db.customer.findUnique({ where: { id: res.locals.customerId }, select: { id: true, name: true, phone: true } });
    if (!customer) return res.status(401).json({ error: 'Account not found.' });
    res.json({ ...customer, role: 'CUSTOMER' });
  } catch (e) { next(e); }
});

// Admin routes require a separately configured secret. Never expose these routes
// publicly without setting a long random ADMIN_API_KEY in the deployment environment.
// Seller sessions use the same signed token format but are restricted to approved sellers.
const requireSeller: express.RequestHandler = (req, res, next) => {
  const header = req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const claims = readToken(token);
  if (!claims || claims.role !== 'SELLER') return res.status(401).json({ error: 'Valid seller login required.' });
  res.locals.sellerId = claims.sub; next();
};

// Seller OTP challenges are purpose-scoped and cannot be exchanged for customer sessions.
app.post('/api/seller/auth/request-otp', authLimiter, async (req, res, next) => {
  try {
    const data = z.object({ phone: z.string().regex(/^[6-9][0-9]{9}$/) }).parse(req.body);
    const seller = await db.seller.findUnique({ where: { phone: data.phone }, select: { id: true, status: true } });
    if (!seller || seller.status !== 'APPROVED') return res.status(403).json({ error: 'Seller account is not approved.' });
    const devOtpEnabled = process.env.OTP_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production';
    if (!devOtpEnabled) return res.status(503).json({ error: 'SMS OTP provider is not configured. Seller OTP login is unavailable until a provider is connected.' });
    const code = String(randomInt(100000, 1000000));
    const hashSecret = process.env.OTP_HASH_SECRET;
    if (!hashSecret || hashSecret.length < 32) return res.status(503).json({ error: 'OTP_HASH_SECRET is not configured.' });
    const codeHash = createHmac('sha256', hashSecret).update(`${data.phone}:${code}`).digest('hex');
    await db.otpChallenge.updateMany({ where: { phone: data.phone, purpose: 'SELLER', consumedAt: null }, data: { consumedAt: new Date() } });
    await db.otpChallenge.create({ data: { phone: data.phone, purpose: 'SELLER', codeHash, expiresAt: new Date(Date.now() + 5 * 60 * 1000) } });
    res.json({ message: 'Development seller OTP created. Do not enable OTP_DEV_MODE in production.', devOtp: code, expiresInSeconds: 300 });
  } catch (e) { next(e); }
});

// Seller OTP verification is separate from customer verification so a customer
// token can never be used to access seller inventory or order-management routes.
app.post('/api/seller/auth/verify-otp', authLimiter, async (req, res, next) => {
  try {
    const data = z.object({ phone: z.string().regex(/^[6-9][0-9]{9}$/), otp: z.string().regex(/^[0-9]{6}$/) }).parse(req.body);
    const challenge = await db.otpChallenge.findFirst({ where: { phone: data.phone, purpose: 'SELLER', consumedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= 5) return res.status(400).json({ error: 'OTP expired or unavailable. Request a new OTP.' });
    const hashSecret = process.env.OTP_HASH_SECRET;
    if (!hashSecret || hashSecret.length < 32) return res.status(503).json({ error: 'OTP verification is not configured.' });
    const submitted = createHmac('sha256', hashSecret).update(`${data.phone}:${data.otp}`).digest();
    const stored = Buffer.from(challenge.codeHash, 'hex');
    if (stored.length !== submitted.length || !timingSafeEqual(stored, submitted)) {
      await db.otpChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      return res.status(400).json({ error: 'Incorrect OTP.' });
    }
    const seller = await db.seller.findUnique({ where: { phone: data.phone } });
    if (!seller || seller.status !== 'APPROVED') return res.status(403).json({ error: 'Seller account is not approved.' });
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });
    const accessToken = signToken({ sub: seller.id, role: 'SELLER', exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 });
    res.json({ accessToken, tokenType: 'Bearer', expiresInSeconds: 86400, seller: { id: seller.id, shopName: seller.shopName, ownerName: seller.ownerName, phone: seller.phone, city: seller.city, role: 'SELLER' } });
  } catch (e) { next(e); }
});
app.get('/api/seller/me', requireSeller, async (_req, res, next) => {
  try { const seller = await db.seller.findUnique({ where: { id: res.locals.sellerId }, select: { id: true, shopName: true, ownerName: true, phone: true, city: true, status: true } });
    if (!seller || seller.status !== 'APPROVED') return res.status(403).json({ error: 'Seller account is not active.' });
    res.json({ ...seller, role: 'SELLER' });
  } catch (e) { next(e); }
});
app.get('/api/seller/summary', requireSeller, async (_req, res, next) => {
  try {
    const products = await db.product.findMany({ where: { sellerId: res.locals.sellerId }, select: { id: true, status: true } });
    const productIds = products.map((item) => item.id);
    const [orderItems, revenue] = productIds.length ? await Promise.all([
      db.orderItem.findMany({ where: { productId: { in: productIds }, order: { status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] } } }, select: { orderId: true }, distinct: ['orderId'] }),
      db.orderItem.aggregate({ where: { productId: { in: productIds }, order: { status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] } } }, _sum: { lineTotalPaise: true } })
    ]) : [[], { _sum: { lineTotalPaise: 0 } }];
    res.json({ productCount: products.length, activeProductCount: products.filter((item) => item.status === 'ACTIVE').length, pendingProductCount: products.filter((item) => item.status === 'DRAFT').length, orderCount: orderItems.length, salesPaise: revenue._sum.lineTotalPaise ?? 0 });
  } catch (e) { next(e); }
});

app.get('/api/seller/products', requireSeller, async (_req, res, next) => {
  try { const items = await db.product.findMany({ where: { sellerId: res.locals.sellerId }, include: { category: { select: { id: true, name: true } } }, orderBy: { updatedAt: 'desc' } }); res.json({ items }); }
  catch (e) { next(e); }
});
app.post('/api/seller/products', requireSeller, publicWriteLimiter, async (req, res, next) => {
  try {
    const data = z.object({ categoryId: z.string().min(1), name: z.string().min(2).max(160), description: z.string().max(3000).default(''), pricePaise: z.number().int().min(100).max(100000000), stock: z.number().int().min(0).max(100000) }).parse(req.body);
    const category = await db.category.findFirst({ where: { id: data.categoryId, active: true } });
    if (!category) return res.status(400).json({ error: 'Active category not found.' });
    const product = await db.product.create({ data: { ...data, sellerId: res.locals.sellerId, status: 'DRAFT' } });
    res.status(201).json({ ...product, message: 'Product submitted for admin review.' });
  } catch (e) { next(e); }
});
// Seller order inbox: return only order lines belonging to the authenticated seller.
app.get('/api/seller/orders', requireSeller, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const where = { items: { some: { product: { sellerId: res.locals.sellerId } } } };
    const [orders, total] = await Promise.all([
      db.order.findMany({
        where,
        include: {
          items: { where: { product: { sellerId: res.locals.sellerId } }, include: { product: { select: { id: true, name: true } } } },
          customer: { select: { name: true, phone: true } },
          address: true
        },
        orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit
      }),
      db.order.count({ where })
    ]);
    res.json({ items: orders, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

app.patch('/api/seller/products/:id/stock', requireSeller, async (req, res, next) => {
  try { const data = z.object({ stock: z.number().int().min(0).max(100000) }).parse(req.body);
    const result = await db.product.updateMany({ where: { id: req.params.id, sellerId: res.locals.sellerId }, data: { stock: data.stock } });
    if (!result.count) return res.status(404).json({ error: 'Product not found for this seller.' });
    const product = await db.product.findUnique({ where: { id: req.params.id } }); res.json(product);
  } catch (e) { next(e); }
});

const adminLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many admin requests. Try again later.' } });
const requireAdmin: express.RequestHandler = (req, res, next) => {
  adminLimiter(req, res, () => {
    const configured = process.env.ADMIN_API_KEY;
    if (!configured || configured.length < 32) return res.status(503).json({ error: 'Admin API is not securely configured. Use a key of at least 32 characters.' });
    const supplied = req.header('x-admin-key') ?? '';
    const expectedBytes = Buffer.from(configured, 'utf8');
    const suppliedBytes = Buffer.from(supplied, 'utf8');
    // Constant-time comparison avoids leaking key-prefix information by response timing.
    if (suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    next();
  });
};

// Admin order operations. Payment status must only be changed by a verified gateway webhook.
app.get('/api/admin/orders', requireAdmin, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25)));
    const status = req.query.status ? String(req.query.status) : undefined;
    const allowed = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];
    if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
    const where = status ? { status: status as any } : {};
    const [items, total] = await Promise.all([
      db.order.findMany({ where, include: { items: true, customer: { select: { id: true, name: true, phone: true } }, address: true }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      db.order.count({ where })
    ]);
    res.json({ items, page, limit, total });
  } catch (e) { next(e); }
});
app.get('/api/admin/summary', requireAdmin, async (_req, res, next) => {
  try {
    const [customers, sellers, pendingSellers, products, activeProducts, orders, paidOrders] = await Promise.all([
      db.customer.count(), db.seller.count(), db.sellerApplication.count({ where: { status: 'PENDING' } }),
      db.product.count(), db.product.count({ where: { status: 'ACTIVE' } }), db.order.count(),
      db.order.aggregate({ where: { status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] } }, _sum: { totalPaise: true } })
    ]);
    res.json({ customers, sellers, pendingSellerApplications: pendingSellers, products, activeProducts, orders, paidOrderValuePaise: paidOrders._sum.totalPaise ?? 0 });
  } catch (e) { next(e); }
});
app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res, next) => {
  try {
    const data = z.object({ status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']) }).parse(req.body);
    const current = await db.order.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ error: 'Order not found.' });
    const transitions: Record<string, string[]> = {
      PENDING_PAYMENT: ['CANCELLED'], PAID: ['PROCESSING', 'CANCELLED'],
      PROCESSING: ['SHIPPED', 'CANCELLED'], SHIPPED: ['DELIVERED'],
      DELIVERED: [], CANCELLED: [], REFUNDED: []
    };
    if (!transitions[current.status]?.includes(data.status)) return res.status(409).json({ error: `Cannot move order from ${current.status} to ${data.status}.` });
    const updated = await db.order.update({ where: { id: current.id }, data: { status: data.status } });
    res.json(updated);
  } catch (e) { next(e); }
});

app.get('/api/admin/seller-applications', requireAdmin, async (_req, res, next) => {
  try { res.json(await db.sellerApplication.findMany({ orderBy: { createdAt: 'desc' } })); } catch (e) { next(e); }
});
app.post('/api/admin/seller-applications/:id/decision', requireAdmin, async (req, res, next) => {
  try {
    const data = z.object({ decision: z.enum(['APPROVED', 'REJECTED']) }).parse(req.body);
    const result = await db.$transaction(async tx => {
      const application = await tx.sellerApplication.findUnique({ where: { id: req.params.id } });
      if (!application) throw new Error('APPLICATION_NOT_FOUND');
      if (application.status !== 'PENDING') throw new Error('APPLICATION_ALREADY_REVIEWED');
      if (data.decision === 'APPROVED') {
        const seller = await tx.seller.create({ data: { shopName: application.shopName, ownerName: application.ownerName, phone: application.phone, city: application.city, status: 'APPROVED' } });
        await tx.sellerApplication.update({ where: { id: application.id }, data: { status: 'APPROVED' } });
        return { applicationId: application.id, sellerId: seller.id, status: 'APPROVED' };
      }
      await tx.sellerApplication.update({ where: { id: application.id }, data: { status: 'REJECTED' } });
      return { applicationId: application.id, status: 'REJECTED' };
    });
    res.json(result);
  } catch (e) {
    if (e instanceof Error && e.message === 'APPLICATION_NOT_FOUND') return res.status(404).json({ error: 'Application not found.' });
    if (e instanceof Error && e.message === 'APPLICATION_ALREADY_REVIEWED') return res.status(409).json({ error: 'Application already reviewed.' });
    if (e instanceof Error && 'code' in e && (e as { code?: string }).code === 'P2002') return res.status(409).json({ error: 'A seller with this phone number already exists.' });
    next(e);
  }
});
app.post('/api/admin/categories', requireAdmin, async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().min(2).max(80), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) }).parse(req.body);
    const category = await db.category.create({ data });
    res.status(201).json(category);
  } catch (e) {
    if (e instanceof Error && 'code' in e && (e as { code?: string }).code === 'P2002') return res.status(409).json({ error: 'Category name or slug already exists.' });
    next(e);
  }
});
app.get('/api/admin/products', requireAdmin, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25)));
    const status = req.query.status ? String(req.query.status) : undefined;
    const allowed = ['DRAFT', 'ACTIVE', 'PAUSED', 'REJECTED'];
    if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Invalid product status.' });
    const where = status ? { status: status as any } : {};
    const [items, total] = await Promise.all([
      db.product.findMany({ where, include: { seller: { select: { shopName: true, phone: true } }, category: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      db.product.count({ where })
    ]);
    res.json({ items, page, limit, total });
  } catch (e) { next(e); }
});
app.patch('/api/admin/products/:id/status', requireAdmin, async (req, res, next) => {
  try {
    const data = z.object({ status: z.enum(['ACTIVE', 'PAUSED', 'REJECTED']) }).parse(req.body);
    const product = await db.product.update({ where: { id: req.params.id }, data: { status: data.status } });
    res.json(product);
  } catch (e) {
    if (e instanceof Error && 'code' in e && (e as { code?: string }).code === 'P2025') return res.status(404).json({ error: 'Product not found.' });
    next(e);
  }
});
app.get('/api/categories', async (_req, res, next) => {
  try { res.json(await db.category.findMany({ where: { active: true }, orderBy: { name: 'asc' } })); } catch (e) { next(e); }
});
app.get('/api/products', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const categoryId = String(req.query.categoryId ?? '').trim();
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    const where = { status: 'ACTIVE' as const, ...(categoryId ? { categoryId } : {}), ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}) };
    const [items, total] = await Promise.all([
      db.product.findMany({ where, include: { seller: { select: { id: true, shopName: true, city: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      db.product.count({ where })
    ]);
    res.json({ items, page, limit, total });
  } catch (e) { next(e); }
});
app.post('/api/seller-applications', publicWriteLimiter, async (req, res, next) => {
  try {
    const data = z.object({ shopName: z.string().min(2).max(120), ownerName: z.string().min(2).max(100), phone: z.string().regex(/^[6-9][0-9]{9}$/), city: z.string().min(2).max(80) }).parse(req.body);
    const application = await db.sellerApplication.create({ data });
    res.status(201).json({ id: application.id, status: application.status, message: 'Application received for review.' });
  } catch (e) { next(e); }
});
app.post('/api/orders', requireCustomer, publicWriteLimiter, async (req, res, next) => {
  try {
    // Authentication/ownership middleware is still required before public deployment.
    // Payment is never captured here; a verified gateway webhook must confirm payment.
    const data = z.object({
      addressId: z.string().min(1),
      items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(20) })).min(1).max(50)
    }).parse(req.body);

    const customerId = String(res.locals.customerId);
    // Combine duplicate product rows to prevent inconsistent stock calculations.
    const quantities = new Map<string, number>();
    for (const item of data.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    if ([...quantities.values()].some(qty => qty > 20)) return res.status(400).json({ error: 'Maximum quantity per product is 20.' });

    const order = await db.$transaction(async tx => {
      const address = await tx.address.findFirst({ where: { id: data.addressId, customerId } });
      if (!address) throw new Error('ADDRESS_NOT_FOUND');
      const ids = [...quantities.keys()];
      const products = await tx.product.findMany({ where: { id: { in: ids }, status: 'ACTIVE' } });
      if (products.length !== ids.length) throw new Error('PRODUCT_UNAVAILABLE');
      const byId = new Map(products.map(product => [product.id, product]));
      const lines = [...quantities.entries()].map(([productId, quantity]) => {
        const product = byId.get(productId)!;
        if (product.stock < quantity) throw new Error('INSUFFICIENT_STOCK');
        return { productId, quantity, unitPricePaise: product.pricePaise, lineTotalPaise: product.pricePaise * quantity };
      });
      // Conditional decrement prevents overselling when concurrent orders arrive.
      for (const line of lines) {
        const changed = await tx.product.updateMany({ where: { id: line.productId, status: 'ACTIVE', stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } } });
        if (changed.count !== 1) throw new Error('INSUFFICIENT_STOCK');
      }
      const totalPaise = lines.reduce((sum, line) => sum + line.lineTotalPaise, 0);
      return tx.order.create({ data: { customerId, addressId: data.addressId, totalPaise, status: 'PENDING_PAYMENT', items: { create: lines } }, include: { items: true } });
    });
    res.status(201).json({ order, paymentRequired: true, message: 'Order reserved. Complete payment through the configured payment gateway.' });
  } catch (e) {
    if (e instanceof Error && e.message === 'ADDRESS_NOT_FOUND') return res.status(400).json({ error: 'Address does not belong to this customer.' });
    if (e instanceof Error && e.message === 'PRODUCT_UNAVAILABLE') return res.status(400).json({ error: 'One or more products are unavailable.' });
    if (e instanceof Error && e.message === 'INSUFFICIENT_STOCK') return res.status(409).json({ error: 'Insufficient stock for one or more products.' });
    next(e);
  }
});
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof z.ZodError) return res.status(400).json({ error: 'Invalid request', details: err.issues });
  console.error(err); res.status(500).json({ error: 'Internal server error' });
});
const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`MAMAKART API listening on ${port}`));
