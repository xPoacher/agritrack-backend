import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../common/auth.guard';
import { SyncService } from './sync.service';

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('pull')
  @Roles('farmer')
  pullChanges(@Query('lastPulledAt') lastPulledAt: string, @Req() req: any) {
    return this.syncService.pullChanges(Number(lastPulledAt || 0), req.user.phone);
  }

  @Post('push')
  @Roles('farmer')
  pushChanges(@Body() body: any, @Req() req: any) {
    return this.syncService.pushChanges(body.changes, req.user.phone);
  }

  @Get('marketplace')
  @Roles('buyer', 'admin')
  getMarketplace(@Query('harvestFrom') harvestFrom?: string, @Query('harvestTo') harvestTo?: string, @Query('buyerEmail') buyerEmail?: string, @Req() req?: any) {
    return this.syncService.getMarketplace(harvestFrom, harvestTo, req?.user?.email || buyerEmail);
  }

  @Post('offer')
  @Roles('buyer')
  submitOffer(
    @Body()
    body: {
      cropId: string;
      price: number;
      requestedKg?: number;
      quantityKg?: number;
      quantity_kg?: number;
    },
    @Req() req: any,
  ) {
    const qty = Number(body.requestedKg ?? body.quantityKg ?? body.quantity_kg);
    return this.syncService.createOffer(
      body.cropId,
      req.user.email,
      req.user.companyName || req.user.email,
      Number(body.price),
      Number.isNaN(qty) ? undefined : qty,
    );
  }

  @Post('offer/respond')
  @Roles('buyer')
  respondToCounter(@Body() body: { offerId: string; status: string }, @Req() req: any) {
    return this.syncService.respondToCounter(body.offerId, req.user.email, body.status);
  }

  @Get('buyer/dashboard')
  @Roles('buyer', 'admin')
  getBuyerDashboard(@Req() req: any) {
    return this.syncService.getBuyerDashboard(req.user.email);
  }
}
