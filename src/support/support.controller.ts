import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { SupportService } from './support.service';

@Controller()
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('public/stats')
  getPublicStats() {
    return this.supportService.getPublicPlatformStats();
  }

  @Post('support/tickets')
  createTicket(@Req() req: any, @Body() body: any) {
    const reporterEmail = req.user?.email || body.reporterEmail;
    const companyName = req.user?.companyName || body.companyName;
    return this.supportService.createTicket({
      reporterEmail,
      companyName,
      category: body.category,
      subject: body.subject,
      description: body.description,
      severity: body.severity,
    });
  }

  @Get('support/tickets/mine')
  getMyTickets(@Req() req: any) {
    const email = req.user?.email || req.query?.reporterEmail;
    return this.supportService.getTicketsByReporter(email);
  }

  @Get('admin/support/tickets')
  getAdminTickets() {
    return this.supportService.getAllTickets();
  }

  @Patch('admin/support/tickets/:id/status')
  updateStatus(@Param('id') id: string, @Body('status') status: string) {
    return this.supportService.updateTicketStatus(id, status);
  }
}
