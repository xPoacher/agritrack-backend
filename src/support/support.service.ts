import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as nodemailer from 'nodemailer';
import { SupportTicket } from './support-ticket.entity';
import { CropCycle } from '../crop-cycle.entity';
import { Offer } from '../sync/offer.entity';
import { Farmer } from '../auth/farmer.entity';
import { Buyer } from '../auth/buyer.entity';

function makeTicketId() {
  return `TKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(CropCycle)
    private readonly cropRepo: Repository<CropCycle>,
    @InjectRepository(Offer)
    private readonly offerRepo: Repository<Offer>,
    @InjectRepository(Farmer)
    private readonly farmerRepo: Repository<Farmer>,
    @InjectRepository(Buyer)
    private readonly buyerRepo: Repository<Buyer>,
  ) {}

  async createTicket(payload: {
    reporterEmail: string;
    companyName?: string;
    category: string;
    subject: string;
    description: string;
    severity?: string;
  }) {
    if (!payload.reporterEmail || !payload.subject?.trim() || !payload.description?.trim()) {
      throw new BadRequestException('Email, subject, and description are required.');
    }

    const ticket = this.ticketRepo.create({
      id: makeTicketId(),
      reporterEmail: payload.reporterEmail,
      companyName: payload.companyName || payload.reporterEmail,
      category: payload.category || 'General',
      subject: payload.subject.trim(),
      description: payload.description.trim(),
      severity: payload.severity || 'Medium',
      status: 'Open',
      createdAt: Date.now(),
    });

    await this.ticketRepo.save(ticket);
    const emailSent = await this.notifyAdminByEmail(ticket);
    return { success: true, ticket, emailSent };
  }

  private async notifyAdminByEmail(ticket: SupportTicket): Promise<boolean> {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail =
      process.env.BREVO_SENDER_EMAIL ||
      process.env.MAIL_FROM ||
      process.env.EMAIL_USER ||
      process.env.SMTP_USER;

    const rawAdmins =
      process.env.ADMIN_EMAILS ||
      process.env.ADMIN_EMAIL ||
      senderEmail ||
      '';

    const recipients = rawAdmins
      .split(',')
      .map((e) => e.trim())
      .filter((e) => e.includes('@'));

    if (!apiKey || !senderEmail || recipients.length === 0) {
      console.log(`[SupportTicket] Saved ${ticket.id} (missing BREVO_API_KEY, sender, or valid admin email).`);
      return false;
    }

    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'AgriTrack Support', email: senderEmail },
          to: recipients.map((email) => ({ email })),
          replyTo: { email: ticket.reporterEmail },
          subject: `[AgriTrack ${ticket.severity}] ${ticket.id}: ${ticket.subject}`,
          textContent: [
            `Ticket ID: ${ticket.id}`,
            `Category: ${ticket.category}`,
            `Severity: ${ticket.severity}`,
            `Reporter: ${ticket.companyName} (${ticket.reporterEmail})`,
            '',
            'Description:',
            ticket.description,
          ].join('\n'),
        }),
      });
      if (!res.ok) {
        console.error('[SupportTicket] Brevo error:', res.status, await res.text());
        return false;
      }
      return true;
    } catch (err) {
      console.error('[SupportTicket] Brevo request failed:', err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  async getTicketsByReporter(reporterEmail: string) {
    if (!reporterEmail) return [];
    return this.ticketRepo.find({
      where: { reporterEmail },
      order: { createdAt: 'DESC' },
    });
  }

  async getAllTickets() {
    return this.ticketRepo.find({ order: { createdAt: 'DESC' } });
  }

  async updateTicketStatus(id: string, status: string) {
    await this.ticketRepo.update({ id }, { status });
    return { success: true };
  }

  async getPublicPlatformStats() {
    const [crops, offers, farmers, buyers] = await Promise.all([
      this.cropRepo.find(),
      this.offerRepo.find(),
      this.farmerRepo.find(),
      this.buyerRepo.find(),
    ]);

    const acceptedOffers = offers.filter((o) => o.status?.startsWith('Accepted'));
    const resolvedOffers = offers.filter(
      (o) => o.status?.startsWith('Accepted') || o.status?.startsWith('Rejected'),
    );
    const fulfillmentRate =
      resolvedOffers.length > 0
        ? Math.round((acceptedOffers.length / resolvedOffers.length) * 100)
        : 100;

    const totalStockKg = crops.reduce((s, c) => s + (Number(c.quantityAvailable ?? 0) || 0), 0);
    const totalTradedKg = acceptedOffers.reduce(
      (s, o) => s + (Number(o.requestedKg ?? 0) || 0),
      0,
    );
    const regions = Array.from(
      new Set(crops.map((c) => c.location).filter(Boolean)),
    );

    return {
      totalFarmers: farmers.length,
      totalBuyers: buyers.length,
      totalCropLots: crops.length,
      totalOffers: offers.length,
      acceptedOffers: acceptedOffers.length,
      resolvedOffers: resolvedOffers.length,
      fulfillmentRate,
      totalStockKg,
      totalTradedKg,
      activeRegions: regions.length,
      updatedAt: Date.now(),
    };
  }
}
