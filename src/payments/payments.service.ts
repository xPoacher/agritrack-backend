import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from './payment.entity';

function makeId(prefix = 'PAY') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
  ) {}

  async getBuyerBillingStatus(buyerEmail: string) {
    const now = Date.now();
    const payments = await this.paymentRepo.find({
      where: { buyerEmail, status: 'COMPLETED' },
      order: { createdAt: 'DESC' },
    });

    const activeSub = payments.find(
      (p) => p.paymentType === 'SUBSCRIPTION' && p.expiresAt && Number(p.expiresAt) > now,
    );
    const unusedCredits = payments.filter(
      (p) => p.paymentType === 'RESERVATION_FEE' && !p.offerId,
    ).length;

    return {
      hasActiveSubscription: Boolean(activeSub),
      subscriptionExpiresAt: activeSub ? Number(activeSub.expiresAt) : null,
      unusedReservationCredits: unusedCredits,
      canSubmitOffers: Boolean(activeSub) || unusedCredits > 0,
      history: payments,
    };
  }

  async checkout(params: {
    buyerEmail: string;
    companyName?: string;
    paymentType: 'SUBSCRIPTION' | 'RESERVATION_FEE';
    phoneNumber?: string;
    cropId?: string;
  }) {
    const { buyerEmail, companyName, paymentType, phoneNumber, cropId } = params;
    if (paymentType !== 'SUBSCRIPTION' && paymentType !== 'RESERVATION_FEE') {
      throw new BadRequestException('Invalid paymentType. Use SUBSCRIPTION or RESERVATION_FEE.');
    }

    const now = Date.now();
    const amountKes = paymentType === 'SUBSCRIPTION' ? 1500 : 150;
    const expiresAt =
      paymentType === 'SUBSCRIPTION' ? now + 30 * 24 * 60 * 60 * 1000 : null;

    const payment = this.paymentRepo.create({
      id: makeId(paymentType === 'SUBSCRIPTION' ? 'SUB' : 'RES'),
      buyerEmail,
      companyName: companyName || buyerEmail,
      paymentType,
      amountKes,
      method: phoneNumber ? 'MPESA' : 'SANDBOX_INSTANT',
      mpesaReceipt: `AGR${now.toString().slice(-7)}`,
      phoneNumber: phoneNumber || null,
      cropId: cropId || null,
      offerId: null,
      status: 'COMPLETED',
      expiresAt,
      createdAt: now,
    });

    await this.paymentRepo.save(payment);
    return { success: true, payment };
  }

  async getAdminRevenueSummary() {
    const all = await this.paymentRepo.find({ order: { createdAt: 'DESC' } });
    const completed = all.filter((p) => p.status === 'COMPLETED');
    const now = Date.now();

    const totalRevenueKes = completed.reduce((s, p) => s + Number(p.amountKes || 0), 0);
    const subscriptionRevenueKes = completed
      .filter((p) => p.paymentType === 'SUBSCRIPTION')
      .reduce((s, p) => s + Number(p.amountKes || 0), 0);
    const reservationRevenueKes = completed
      .filter((p) => p.paymentType === 'RESERVATION_FEE')
      .reduce((s, p) => s + Number(p.amountKes || 0), 0);
    const activeSubscribers = new Set(
      completed
        .filter((p) => p.paymentType === 'SUBSCRIPTION' && p.expiresAt && Number(p.expiresAt) > now)
        .map((p) => p.buyerEmail),
    ).size;

    return {
      totalRevenueKes,
      subscriptionRevenueKes,
      reservationRevenueKes,
      activeSubscribers,
      totalTransactions: completed.length,
      recentPayments: all,
    };
  }
}
