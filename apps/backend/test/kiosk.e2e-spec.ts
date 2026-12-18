/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies and jest mock calls are untyped by design */
// Kiosk end-to-end API test against a REAL, migrated + seeded Postgres.
// Opt-in so a plain `npm run test:e2e` never needs a database:
//   KIOSK_E2E=1 DATABASE_URL=... JWT_SECRET=x npx prisma migrate deploy &&
//   npx ts-node prisma/seed.ts && KIOSK_E2E=1 npm run test:e2e -- kiosk
// Uses the seeded demo branch (owner@demo.local / Password123!).
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

const run = process.env.KIOSK_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';

run('Kiosk API (e2e)', () => {
  let app: INestApplication<App>;
  let owner: ReturnType<typeof request.agent>;
  let token: string;

  const order = (over: Record<string, unknown> = {}, tok = token) =>
    request(app.getHttpServer())
      .post(`/api/v1/public/kiosk/${tok}/order`)
      .send({
        requestId: randomUUID(),
        serviceType: 'TAKEAWAY',
        items: [{ menuItemId: 'demo-item-cola', quantity: 1, modifierIds: [] }],
        ...over,
      });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api', { exclude: [] });
    await app.init();
    owner = request.agent(app.getHttpServer());
    await owner
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    const res = await owner
      .post(`/api/v1/settings/kiosk/enable?branchId=${BRANCH}`)
      .expect(201);
    token = res.body.kioskToken;
  });

  afterAll(async () => {
    await app.close();
  });

  const pub = (path: string) => `/api/v1/public/kiosk/${path}`;

  it('serves the customer menu with currency and tax config', async () => {
    const res = await request(app.getHttpServer()).get(pub(token)).expect(200);
    expect(res.body.currency).toBeDefined();
    expect(res.body.taxLabel).toBeDefined();
    expect(res.body.categories.length).toBeGreaterThan(0);
  });

  it('creates exactly one order per requestId, even under parallel retries', async () => {
    const requestId = randomUUID();
    const send = () =>
      request(app.getHttpServer())
        .post(pub(`${token}/order`))
        .send({
          requestId,
          serviceType: 'DINE_IN',
          items: [
            { menuItemId: 'demo-item-cola', quantity: 3, modifierIds: [] },
          ],
        });
    const results = await Promise.all([send(), send(), send(), send()]);
    results.forEach((r) => expect(r.status).toBe(201));
    expect(new Set(results.map((r) => r.body.orderNumber)).size).toBe(1);
  });

  it('prices on the server: quantity x (item + modifiers), ignoring client money', async () => {
    const res = await request(app.getHttpServer())
      .post(pub(`${token}/order`))
      .send({
        requestId: randomUUID(),
        serviceType: 'TAKEAWAY',
        totalAmount: 1, // must be ignored
        items: [
          {
            menuItemId: 'demo-item-margherita',
            quantity: 2,
            modifierIds: ['demo-mod-cheese'],
          },
        ],
      })
      .expect(201);
    // seeded: 420 + 60 extra cheese, x2
    expect(Number(res.body.totalAmount)).toBe(960);
    expect(res.body.paid).toBe(false);
    expect(res.body).not.toHaveProperty('id');
  });

  it('enforces modifier rules and rejects unknown items', async () => {
    await order({
      items: [
        { menuItemId: 'demo-item-margherita', quantity: 1, modifierIds: [] },
      ],
    }).expect(400);
    await order({
      items: [{ menuItemId: 'does-not-exist', quantity: 1, modifierIds: [] }],
    }).expect(409);
    await order({ items: [] }).expect(400);
    await order({ requestId: 'not-a-uuid' }).expect(400);
  });

  it('a kiosk order reaches the KDS once staff accept it, and the kiosk token cannot read it', async () => {
    const requestId = randomUUID();
    const placed = await request(app.getHttpServer())
      .post(pub(`${token}/order`))
      .send({
        requestId,
        serviceType: 'DINE_IN',
        items: [
          {
            menuItemId: 'demo-item-paneer-tikka',
            quantity: 1,
            modifierIds: [],
          },
        ],
      })
      .expect(201);
    // Kiosk orders wait for acceptance like QR orders (unless the branch
    // auto-confirms): no KDS ticket until staff accept.
    const before = await owner
      .get(`/api/v1/kds/tickets?branchId=${BRANCH}`)
      .expect(200);
    expect(
      before.body.some(
        (t: { order: { orderNumber: string } }) =>
          t.order.orderNumber === placed.body.orderNumber,
      ),
    ).toBe(false);
    const list = await owner
      .get(`/api/v1/orders?branchId=${BRANCH}`)
      .expect(200);
    const found = list.body.find(
      (o: { orderNumber: string }) => o.orderNumber === placed.body.orderNumber,
    );
    expect(found).toBeDefined();
    await owner
      .post(`/api/v1/orders/${found.id}/accept?branchId=${BRANCH}`)
      .expect(201);
    const tickets = await owner
      .get(`/api/v1/kds/tickets?branchId=${BRANCH}`)
      .expect(200);
    const hit = tickets.body.find(
      (t: { order: { orderNumber: string } }) =>
        t.order.orderNumber === placed.body.orderNumber,
    );
    expect(hit).toBeDefined();
  });

  it('a counter-QR phone order gets its own status link: stage, bill and pay', async () => {
    const anon = request(app.getHttpServer());
    const placed = await order({
      source: 'phone',
      items: [{ menuItemId: 'demo-item-cola', quantity: 2, modifierIds: [] }],
    }).expect(201);
    const statusToken: string = placed.body.statusToken;
    expect(statusToken).toEqual(expect.any(String));
    const status = (expected = 200) =>
      anon.get(`/api/v1/public/order-status/${statusToken}`).expect(expected);

    const first = await status();
    expect(first.body.stage).toBe('AWAITING_ACCEPTANCE');
    expect(first.body.paid).toBe(false);
    expect(first.body.order.orderNumber).toBe(placed.body.orderNumber);
    expect(first.body.order.balanceDue).toBe(Number(placed.body.totalAmount));
    expect(JSON.stringify(first.body)).not.toMatch(/"id"|createdById/);

    // Staff see it labelled as a counter-QR order and accept it.
    const list = await owner
      .get(`/api/v1/orders?branchId=${BRANCH}`)
      .expect(200);
    const found = list.body.find(
      (o: { orderNumber: string }) => o.orderNumber === placed.body.orderNumber,
    );
    expect(found.notes).toBe('Counter QR · Takeaway');
    await owner
      .post(`/api/v1/orders/${found.id}/accept?branchId=${BRANCH}`)
      .expect(201);
    expect((await status()).body.stage).toBe('RECEIVED');

    // The kitchen marks it ready: the phone says so.
    const tickets = await owner
      .get(`/api/v1/kds/tickets?branchId=${BRANCH}`)
      .expect(200);
    const mine = tickets.body.filter(
      (t: { order: { orderNumber: string } }) =>
        t.order.orderNumber === placed.body.orderNumber,
    );
    expect(mine.length).toBeGreaterThan(0);
    for (const t of mine as { id: string }[]) {
      for (const next of ['ACCEPTED', 'PREPARING', 'READY']) {
        await owner
          .patch(`/api/v1/kds/tickets/${t.id}/status?branchId=${BRANCH}`)
          .send({ status: next })
          .expect(200);
      }
    }
    expect((await status()).body.stage).toBe('READY');

    // Paid at the counter afterwards: the same link shows it paid.
    await owner
      .post(`/api/v1/orders/${found.id}/checkout?branchId=${BRANCH}`)
      .send({
        payments: [{ method: 'UPI', amount: Number(placed.body.totalAmount) }],
      })
      .expect(201);
    const paid = await status();
    expect(paid.body.paid).toBe(true);
    expect(paid.body.order.balanceDue).toBe(0);

    // A bill-share token or garbage never opens a status page.
    await anon.get('/api/v1/public/order-status/not-a-token').expect(401);
  });

  it('"order more" from a phone adds to its open order once, and starts a new one after payment', async () => {
    const anon = request(app.getHttpServer());
    const cola = (quantity: number) => [
      { menuItemId: 'demo-item-cola', quantity, modifierIds: [] },
    ];
    const placed = await order({ source: 'phone', items: cola(1) }).expect(201);
    const statusToken: string = placed.body.statusToken;
    const status = () =>
      anon.get(`/api/v1/public/order-status/${statusToken}`).expect(200);

    // Still waiting for acceptance: the round joins the same order.
    const requestId = randomUUID();
    const more = await order({
      source: 'phone',
      requestId,
      appendTo: statusToken,
      items: cola(2),
    }).expect(201);
    expect(more.body.appended).toBe(true);
    expect(more.body.orderNumber).toBe(placed.body.orderNumber);
    // A retried submit (lost response) does not add it twice.
    const retry = await order({
      source: 'phone',
      requestId,
      appendTo: statusToken,
      items: cola(2),
    }).expect(201);
    expect(retry.body.orderNumber).toBe(placed.body.orderNumber);
    const merged = await status();
    const qty = merged.body.order.items.reduce(
      (n: number, i: { quantity: number }) => n + i.quantity,
      0,
    );
    expect(qty).toBe(3);

    // Accepting sends every line to the kitchen exactly once.
    const list = await owner
      .get(`/api/v1/orders?branchId=${BRANCH}`)
      .expect(200);
    const found = list.body.find(
      (o: { orderNumber: string }) => o.orderNumber === placed.body.orderNumber,
    );
    await owner
      .post(`/api/v1/orders/${found.id}/accept?branchId=${BRANCH}`)
      .expect(201);
    const tickets = await owner
      .get(`/api/v1/kds/tickets?branchId=${BRANCH}`)
      .expect(200);
    const ticketQty = tickets.body
      .filter(
        (t: { order: { orderNumber: string } }) =>
          t.order.orderNumber === placed.body.orderNumber,
      )
      .flatMap((t: { items: { orderItem: { quantity: number } }[] }) => t.items)
      .reduce(
        (n: number, i: { orderItem: { quantity: number } }) =>
          n + i.orderItem.quantity,
        0,
      );
    expect(ticketQty).toBe(3);

    // Once paid, "order more" becomes a new order.
    await owner
      .post(`/api/v1/orders/${found.id}/checkout?branchId=${BRANCH}`)
      .send({
        payments: [
          { method: 'UPI', amount: Number(merged.body.order.totalAmount) },
        ],
      })
      .expect(201);
    const fresh = await order({
      source: 'phone',
      appendTo: statusToken,
      items: cola(1),
    }).expect(201);
    expect(fresh.body.appended).toBeUndefined();
    expect(fresh.body.orderNumber).not.toBe(placed.body.orderNumber);

    // A token that does not verify is ignored, not an error.
    const junk = await order({ appendTo: 'garbage', items: cola(1) }).expect(
      201,
    );
    expect(junk.body.appended).toBeUndefined();
  });

  it('pay-first counter QR: held from the kitchen until staff take the UPI payment', async () => {
    const anon = request(app.getHttpServer());
    await owner
      .patch(`/api/v1/settings/restaurant?branchId=${BRANCH}`)
      .send({ upiVpa: 'shop@upi', upiPayeeName: 'Demo' })
      .expect(200);
    await owner
      .patch(`/api/v1/settings/branch?branchId=${BRANCH}`)
      .send({ qrPayFirst: true })
      .expect(200);
    try {
      const menu = await anon.get(pub(token)).expect(200);
      expect(menu.body.payFirst).toBe(true);
      const placed = await order({ source: 'phone' }).expect(201);
      const statusToken: string = placed.body.statusToken;
      const status = () =>
        anon.get(`/api/v1/public/order-status/${statusToken}`).expect(200);
      const first = await status();
      expect(first.body.stage).toBe('WAITING_PAYMENT');
      expect(first.body.paymentClaimed).toBe(false);
      expect(first.body.upi).toEqual(
        expect.objectContaining({ vpa: 'shop@upi' }),
      );

      // "I've paid": a hint for the cashier, never a payment.
      const claimed = await anon
        .post(`/api/v1/public/order-status/${statusToken}/paid`)
        .send({ ref: '4123 5678<script>' })
        .expect(201);
      expect(claimed.body.paymentClaimed).toBe(true);
      expect(claimed.body.paid).toBe(false);
      expect(claimed.body.stage).toBe('WAITING_PAYMENT');

      const list = await owner
        .get(`/api/v1/orders?branchId=${BRANCH}`)
        .expect(200);
      const found = list.body.find(
        (o: { orderNumber: string }) =>
          o.orderNumber === placed.body.orderNumber,
      );
      expect(found.notes).toContain(
        'Guest says paid by UPI (ref 41235678script)',
      );
      const ticketsFor = async () =>
        (
          await owner.get(`/api/v1/kds/tickets?branchId=${BRANCH}`).expect(200)
        ).body.filter(
          (t: { order: { orderNumber: string } }) =>
            t.order.orderNumber === placed.body.orderNumber,
        );
      expect(await ticketsFor()).toHaveLength(0);

      // The cashier checks the bank app and takes it as UPI: kitchen gets it.
      await owner
        .post(`/api/v1/orders/${found.id}/checkout?branchId=${BRANCH}`)
        .send({
          payments: [
            { method: 'UPI', amount: Number(placed.body.totalAmount) },
          ],
        })
        .expect(201);
      expect((await ticketsFor()).length).toBeGreaterThan(0);
      const paid = await status();
      expect(paid.body.paid).toBe(true);
      expect(paid.body.stage).toBe('RECEIVED');
      await anon
        .post(`/api/v1/public/order-status/${statusToken}/paid`)
        .send({})
        .expect(409);
    } finally {
      await owner
        .patch(`/api/v1/settings/branch?branchId=${BRANCH}`)
        .send({ qrPayFirst: false })
        .expect(200);
    }
  });

  it('a table QR card seats a phone dine-in order at that table', async () => {
    const prisma = app.get(PrismaService);
    const tag = randomUUID().slice(0, 8);
    const qr = randomUUID().replace(/-/g, '');
    const floor = await prisma.floor.create({
      data: { branchId: BRANCH, name: `Kiosk floor ${tag}` },
    });
    const table = await prisma.table.create({
      data: { floorId: floor.id, number: `K${tag}`, qrToken: qr },
    });
    const anon = request(app.getHttpServer());

    const menu = await anon.get(`${pub(token)}?table=${qr}`).expect(200);
    expect(menu.body.table).toEqual({ number: `K${tag}` });
    // Junk or unknown table tokens are ignored, not errors.
    expect(
      (await anon.get(`${pub(token)}?table=nope`).expect(200)).body.table,
    ).toBeNull();

    const placed = await order({
      source: 'phone',
      serviceType: 'DINE_IN',
      tableToken: qr,
    }).expect(201);
    const list = await owner
      .get(`/api/v1/orders?branchId=${BRANCH}`)
      .expect(200);
    const found = list.body.find(
      (o: { orderNumber: string }) => o.orderNumber === placed.body.orderNumber,
    );
    expect(found.tableId).toBe(table.id);
    expect(found.notes).toBe(`Table QR · Table K${tag} · Dine-in`);

    // Takeaway from a table card is not seated.
    const away = await order({ source: 'phone', tableToken: qr }).expect(201);
    const list2 = await owner
      .get(`/api/v1/orders?branchId=${BRANCH}`)
      .expect(200);
    const awayOrder = list2.body.find(
      (o: { orderNumber: string }) => o.orderNumber === away.body.orderNumber,
    );
    expect(awayOrder.tableId).toBeNull();
  });

  it('the QR ordering mode picks the shop-wide QR, table cards, or both', async () => {
    const prisma = app.get(PrismaService);
    const tag = randomUUID().slice(0, 8);
    const qr = randomUUID().replace(/-/g, '');
    const floor = await prisma.floor.create({
      data: { branchId: BRANCH, name: `Mode floor ${tag}` },
    });
    const table = await prisma.table.create({
      data: { floorId: floor.id, number: `M${tag}`, qrToken: qr },
    });
    const anon = request(app.getHttpServer());
    const setMode = (qrOrderingMode: string) =>
      owner
        .patch(`/api/v1/settings/branch?branchId=${BRANCH}`)
        .send({ qrOrderingMode });
    const seatedAt = async (orderNumber: string) => {
      const list = await owner
        .get(`/api/v1/orders?branchId=${BRANCH}`)
        .expect(200);
      return list.body.find(
        (o: { orderNumber: string }) => o.orderNumber === orderNumber,
      ).tableId as string | null;
    };
    const dineIn = { source: 'phone', serviceType: 'DINE_IN' };

    await setMode('ANYWHERE').expect(400);
    try {
      // Table QRs only: the shop-wide QR asks the guest to scan their table.
      await setMode('TABLE').expect(200);
      const shopMenu = await anon.get(pub(token)).expect(200);
      expect(shopMenu.body.tableRequired).toBe(true);
      await order({ source: 'phone' }).expect(400);
      const cardMenu = await anon.get(`${pub(token)}?table=${qr}`).expect(200);
      expect(cardMenu.body).toMatchObject({
        table: { number: `M${tag}` },
        tableRequired: false,
      });
      const seated = await order({ ...dineIn, tableToken: qr }).expect(201);
      expect(await seatedAt(seated.body.orderNumber)).toBe(table.id);
      // The kiosk touchscreen is not a phone and still orders.
      await order().expect(201);

      // One shop-wide QR: table cards order untabled.
      await setMode('SHOP').expect(200);
      const shop = await anon.get(`${pub(token)}?table=${qr}`).expect(200);
      expect(shop.body).toMatchObject({ table: null, tableRequired: false });
      const untabled = await order({ ...dineIn, tableToken: qr }).expect(201);
      expect(await seatedAt(untabled.body.orderNumber)).toBeNull();
      await order({ source: 'phone' }).expect(201);
    } finally {
      await setMode('BOTH').expect(200);
    }
    // Both: either QR orders.
    await order({ source: 'phone' }).expect(201);
    const both = await order({ ...dineIn, tableToken: qr }).expect(201);
    expect(await seatedAt(both.body.orderNumber)).toBe(table.id);
  });

  it('the public kiosk surface exposes no staff or admin API', async () => {
    const anon = request(app.getHttpServer());
    await anon.get(`/api/v1/kds/tickets?branchId=${BRANCH}`).expect(401);
    await anon.get(`/api/v1/orders?branchId=${BRANCH}`).expect(401);
    await anon.get(`/api/v1/settings?branchId=${BRANCH}`).expect(401);
    await anon
      .post(`/api/v1/settings/kiosk/rotate?branchId=${BRANCH}`)
      .expect(401);
    await anon.get('/api/v1/customers?branchId=' + BRANCH).expect(401);
  });

  it('rotating the token kills the old URL; disabling removes the kiosk', async () => {
    const rotated = await owner
      .post(`/api/v1/settings/kiosk/rotate?branchId=${BRANCH}`)
      .expect(201);
    expect(rotated.body.kioskToken).not.toBe(token);
    await request(app.getHttpServer()).get(pub(token)).expect(404);
    await order({}, token).expect(404);
    await request(app.getHttpServer())
      .get(pub(rotated.body.kioskToken))
      .expect(200);
    await owner
      .post(`/api/v1/settings/kiosk/disable?branchId=${BRANCH}`)
      .expect(201);
    await request(app.getHttpServer())
      .get(pub(rotated.body.kioskToken))
      .expect(404);
  });

  it('will not let the kiosk be left with no service option', async () => {
    await owner
      .patch(`/api/v1/settings/branch?branchId=${BRANCH}`)
      .send({ kioskDineInEnabled: false, kioskTakeawayEnabled: false })
      .expect(400);
  });
});
