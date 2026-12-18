/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped by design */
// Customer QR ordering mode (Settings > Customer kiosk) against a REAL,
// migrated + seeded Postgres. Runs with the kiosk suite's flag:
//   KIOSK_E2E=1 npm run test:e2e -- qr-ordering-mode
// Its own app with the rate limiter stubbed out, because the kiosk suite
// already uses the whole per-minute order allowance on its own.
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

const run = process.env.KIOSK_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';

run('Customer QR ordering mode (e2e)', () => {
  let app: INestApplication<App>;
  let owner: ReturnType<typeof request.agent>;
  let token: string;

  const pub = (path: string) => `/api/v1/public/kiosk/${path}`;
  const order = (over: Record<string, unknown> = {}) =>
    request(app.getHttpServer())
      .post(pub(`${token}/order`))
      .send({
        requestId: randomUUID(),
        serviceType: 'TAKEAWAY',
        items: [{ menuItemId: 'demo-item-cola', quantity: 1, modifierIds: [] }],
        ...over,
      });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: () =>
          Promise.resolve({
            totalHits: 1,
            timeToExpire: 60,
            isBlocked: false,
            timeToBlockExpire: 0,
          }),
      })
      .compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api', { exclude: [] });
    await app.init();
    owner = request.agent(app.getHttpServer());
    await owner
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    // 'enable' keeps an existing kiosk address, so this does not rotate it.
    const res = await owner
      .post(`/api/v1/settings/kiosk/enable?branchId=${BRANCH}`)
      .expect(201);
    token = res.body.kioskToken;
  });

  afterAll(async () => {
    await app.close();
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
});
