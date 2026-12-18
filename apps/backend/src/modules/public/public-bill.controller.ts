import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PublicBillService } from './public-bill.service';

// Unauthenticated by design: the guest bill QR. Reachable only with the
// short-lived signed token OrdersController.createBillShare issues.
@ApiTags('public')
@Controller('v1/public/bill')
export class PublicBillController {
  constructor(private readonly publicBill: PublicBillService) {}

  // The response is one guest's bill: never store it in a shared cache or proxy.
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get(':token')
  getBill(@Param('token') token: string) {
    return this.publicBill.getByToken(token);
  }
}

// Unauthenticated by design: a counter-QR guest watching (and paying) the one
// order their phone placed. Reachable only with the signed status token the
// kiosk order endpoint returned to that phone.
@ApiTags('public')
@Controller('v1/public/order-status')
export class PublicOrderStatusController {
  constructor(private readonly publicBill: PublicBillService) {}

  @Header('Cache-Control', 'no-store')
  // The status page polls every few seconds while the guest waits.
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Get(':token')
  getStatus(@Param('token') token: string) {
    return this.publicBill.getOrderStatus(token);
  }
}
