import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('status')
  getStatus(@Req() req: any) {
    const email = req.user?.email || req.query?.buyerEmail;
    return this.paymentsService.getBuyerBillingStatus(email);
  }

  @Post('checkout')
  checkout(@Req() req: any, @Body() body: any) {
    const buyerEmail = req.user?.email || body.buyerEmail;
    const companyName = req.user?.companyName || body.companyName;
    return this.paymentsService.checkout({
      buyerEmail,
      companyName,
      paymentType: body.paymentType,
      phoneNumber: body.phoneNumber,
      cropId: body.cropId,
    });
  }

  @Get('admin/revenue')
  getAdminRevenue() {
    return this.paymentsService.getAdminRevenueSummary();
  }
}
