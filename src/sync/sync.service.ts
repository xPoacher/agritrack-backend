import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { CropCycle } from '../crop-cycle.entity';
import { Offer } from './offer.entity';
import { Payment } from '../payments/payment.entity';
import { Farmer } from '../auth/farmer.entity';
import { SmsService } from '../sms/sms.service';

const generateId = () =>
  Array.from({ length: 16 }, () =>
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[Math.floor(Math.random() * 62)]
  ).join('');

@Injectable()
export class SyncService {
  constructor(
    @InjectRepository(CropCycle) private readonly cropRepo: Repository<CropCycle>,
    @InjectRepository(Offer) private readonly offerRepo: Repository<Offer>,
    @InjectRepository(Farmer) private readonly farmerRepo: Repository<Farmer>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly smsService: SmsService,
  ) {}

  async pullChanges(lastPulledAt: number, farmerId: string) {
    const isInitial = !lastPulledAt || lastPulledAt === 0;
    const crops = isInitial
      ? await this.cropRepo.find({ where: { farmerId } })
      : await this.cropRepo.find({ where: { farmerId, lastModified: MoreThan(lastPulledAt) } });

    const formatCrop = (c: CropCycle) => ({
      id: c.id,
      crop_type: c.cropType,
      expected_yield: Number(c.expectedYield),
      quantity_available: Number(c.quantityAvailable),
      location: c.location,
      harvest_status: c.harvestStatus,
      date_planted: Number(c.datePlanted),
      estimated_harvest_date: c.estimatedHarvestDate ? Number(c.estimatedHarvestDate) : null,
      farmer_id: c.farmerId,
    });

    const allFarmerCrops = await this.cropRepo.find({ where: { farmerId } });
    const cropIds = allFarmerCrops.map((c) => c.id);
    const offers = cropIds.length
      ? await this.offerRepo.find({ where: { cropId: In(cropIds) } })
      : [];

    const formatOffer = (o: Offer) => ({
      id: o.id,
      crop_id: o.cropId,
      buyer_email: o.buyerEmail,
      company_name: o.companyName,
      offered_price_per_kg: Number(o.offeredPricePerKg),
      requested_kg: o.requestedKg != null ? Number(o.requestedKg) : null,
      status: o.status,
    });

    return {
      changes: {
        crop_cycles: {
          created: isInitial ? crops.map(formatCrop) : [],
          updated: isInitial ? [] : crops.map(formatCrop),
          deleted: [],
        },
        offers: {
          created: isInitial ? offers.map(formatOffer) : [],
          updated: isInitial ? [] : offers.map(formatOffer),
          deleted: [],
        },
      },
      timestamp: Date.now(),
    };
  }

  async pushChanges(changes: any, farmerId: string) {
    const now = Date.now();
    const upsertCrops = [
      ...(changes?.crop_cycles?.created || []),
      ...(changes?.crop_cycles?.updated || []),
    ];

    for (const raw of upsertCrops) {
      const entity = this.cropRepo.create({
        id: raw.id,
        cropType: raw.crop_type,
        expectedYield: Number(raw.expected_yield),
        quantityAvailable: Number(raw.quantity_available ?? 0),
        location: raw.location,
        harvestStatus: raw.harvest_status,
        datePlanted: Number(raw.date_planted || now),
        estimatedHarvestDate: raw.estimated_harvest_date ? Number(raw.estimated_harvest_date) : null,
        farmerId,
        lastModified: now,
      });
      await this.cropRepo.save(entity);
    }

    if (changes?.crop_cycles?.deleted?.length) {
      await this.cropRepo.delete({ id: In(changes.crop_cycles.deleted), farmerId });
    }

    const updatedOffers = changes?.offers?.updated || [];
    for (const rawOffer of updatedOffers) {
      const existing = await this.offerRepo.findOne({ where: { id: rawOffer.id } });
      if (!existing) continue;
      // NFR3 Conflict Rule: USSD decision takes precedence if already resolved offline via USSD
      if (existing.status.includes('USSD')) continue;

      const wasAccepted = existing.status?.startsWith('Accepted');
      existing.status = rawOffer.status;
      if (rawOffer.offered_price_per_kg) {
        existing.offeredPricePerKg = Number(rawOffer.offered_price_per_kg);
      }
      const pushedKg = rawOffer.requested_kg ?? rawOffer.requestedKg;
      if (pushedKg !== undefined && pushedKg !== null && !Number.isNaN(Number(pushedKg))) {
        existing.requestedKg = Number(pushedKg);
      }
      await this.offerRepo.save(existing);

      const nowAccepted = existing.status?.startsWith('Accepted');
      const cropAlreadyPushed = upsertCrops.some((c) => c.id === existing.cropId);
      if (!wasAccepted && nowAccepted && !cropAlreadyPushed && Number(existing.requestedKg) > 0) {
        const crop = await this.cropRepo.findOne({ where: { id: existing.cropId } });
        if (crop) {
          const nextAvail = Math.max(0, Number(crop.quantityAvailable ?? 0) - Number(existing.requestedKg));
          crop.quantityAvailable = nextAvail;
          if (nextAvail === 0) crop.harvestStatus = 'Out of Stock';
          crop.lastModified = now;
          await this.cropRepo.save(crop);
        }
      }
    }

    return { success: true };
  }

  async getMarketplace(harvestFrom?: string, harvestTo?: string, buyerEmail?: string) {
    let hasActiveSubForContacts = false;
    if (buyerEmail) {
      const now = Date.now();
      const buyerPayments = await this.paymentRepo.find({
        where: { buyerEmail, paymentType: 'SUBSCRIPTION', status: 'COMPLETED' },
      });
      hasActiveSubForContacts = buyerPayments.some(
        (p) => p.expiresAt && Number(p.expiresAt) > now,
      );
    }
    const allCrops = await this.cropRepo.find();
    const allOffers = await this.offerRepo.find();
    const farmers = await this.farmerRepo.find();

    const fromTs = harvestFrom ? Date.parse(harvestFrom) : null;
    const toTs = harvestTo ? Date.parse(harvestTo) : null;

    return allCrops
      .filter((c) => Number(c.quantityAvailable) > 0 || c.harvestStatus === 'Planted')
      .filter((c) => {
        if (!fromTs && !toTs) return true;
        if (!c.estimatedHarvestDate) return false;
        const est = Number(c.estimatedHarvestDate);
        if (fromTs && !Number.isNaN(fromTs) && est < fromTs) return false;
        if (toTs && !Number.isNaN(toTs) && est > toTs) return false;
        return true;
      })
      .map((crop) => {
        const farmer = farmers.find((f) => f.phone === crop.farmerId);
        const farmerCrops = allCrops.filter((c) => c.farmerId === crop.farmerId);
        const farmerCropIds = new Set(farmerCrops.map((c) => c.id));
        const farmerOffers = allOffers.filter((o) => farmerCropIds.has(o.cropId));
        const acceptedOffers = farmerOffers.filter((o) => o.status?.startsWith('Accepted')).length;
        const resolvedOffers = farmerOffers.filter(
          (o) => o.status?.startsWith('Accepted') || o.status?.startsWith('Rejected')
        ).length;
        const successRate = resolvedOffers > 0 ? Math.round((acceptedOffers / resolvedOffers) * 100) : 100;
        const bids = allOffers.filter((o) => o.cropId === crop.id);
        const topBid = bids.length ? Math.max(...bids.map((b) => Number(b.offeredPricePerKg))) : null;

        return {
          ...crop,
          farmerName: farmer?.name || crop.farmerId,
          farmerPhone: hasActiveSubForContacts
            ? (farmer?.phone || (crop.farmerId?.startsWith("+") || /^0\d{9}$/.test(crop.farmerId || "") ? crop.farmerId : null))
            : null,
          contactLocked: !hasActiveSubForContacts,
          successRate: `${successRate}%`,
          topBid,
        };
      });
  }

  async createOffer(
    cropId: string,
    buyerEmail: string,
    companyName: string,
    price: number,
    requestedKg?: number,
  ) {
    const now = Date.now();
    const buyerPayments = await this.paymentRepo.find({
      where: { buyerEmail, status: 'COMPLETED' },
      order: { createdAt: 'ASC' },
    });
    const hasActiveSub = buyerPayments.some(
      (p) => p.paymentType === 'SUBSCRIPTION' && p.expiresAt && Number(p.expiresAt) > now,
    );
    const unusedCredit = buyerPayments.find(
      (p) => p.paymentType === 'RESERVATION_FEE' && !p.offerId,
    );
    const canSubmitOffers = hasActiveSub || Boolean(unusedCredit);
    if (!canSubmitOffers) {
      throw new BadRequestException(
        'Active subscription (KES 1,500/mo) or reservation fee (KES 150) required before submitting offers.',
      );
    }

    const crop = await this.cropRepo.findOne({ where: { id: cropId } });
    if (!crop) throw new NotFoundException('Crop batch not found');

    const availableKg =
      crop.harvestStatus === 'Harvested'
        ? Number(crop.quantityAvailable ?? 0)
        : Number(crop.expectedYield ?? crop.quantityAvailable ?? 0);

    if (!Number.isFinite(price) || price <= 0) {
      throw new BadRequestException('Offer price per kg must be greater than 0.');
    }
    if (availableKg <= 0) {
      throw new BadRequestException('This crop batch has 0 kg available.');
    }
    if (requestedKg !== undefined) {
      if (!Number.isFinite(requestedKg) || requestedKg <= 0) {
        throw new BadRequestException('Quantity to reserve (kg) must be greater than 0.');
      }
      if (requestedKg > availableKg) {
        throw new BadRequestException(
          `Requested quantity (${requestedKg} kg) exceeds available stock (${availableKg} kg).`,
        );
      }
    }

    const offer = this.offerRepo.create({
      id: generateId(),
      cropId,
      buyerEmail,
      companyName: companyName || buyerEmail,
      offeredPricePerKg: price,
      requestedKg: requestedKg ?? null,
      status: 'Pending',
    });
    await this.offerRepo.save(offer);
    if (!hasActiveSub && unusedCredit) {
      unusedCredit.offerId = offer.id;
      await this.paymentRepo.save(unusedCredit);
    }

    if (crop.farmerId) {
      const ussdCode = process.env.USSD_CODE || '*384*1234#';
      const qtyLabel = requestedKg ? ` for ${requestedKg} kg of` : ' for your';
      await this.smsService.sendSms(
        crop.farmerId,
        `AgriTrack Bid: ${offer.companyName} offered KES ${price}/kg${qtyLabel} ${crop.cropType}. Open app or dial ${ussdCode} to respond.`
      );
    }

    return { success: true, offer };
  }

  async respondToCounter(offerId: string, buyerEmail: string, status: string) {
    const existing = await this.offerRepo.findOne({ where: { id: offerId, buyerEmail } });
    if (!existing) return { success: false };
    const wasAccepted = existing.status?.startsWith('Accepted');
    existing.status = status;
    await this.offerRepo.save(existing);

    if (!wasAccepted && status?.startsWith('Accepted') && Number(existing.requestedKg) > 0) {
      const crop = await this.cropRepo.findOne({ where: { id: existing.cropId } });
      if (crop) {
        const nextAvail = Math.max(0, Number(crop.quantityAvailable ?? 0) - Number(existing.requestedKg));
        crop.quantityAvailable = nextAvail;
        if (nextAvail === 0) crop.harvestStatus = 'Out of Stock';
        crop.lastModified = Date.now();
        await this.cropRepo.save(crop);
      }
    }
    return { success: true };
  }

  async getBuyerDashboard(buyerEmail: string) {
    const myOffers = await this.offerRepo.find({ where: { buyerEmail } });
    const allCrops = await this.cropRepo.find();
    const farmers = await this.farmerRepo.find();

    return myOffers.map((offer) => {
      const crop = allCrops.find((c) => c.id === offer.cropId);
      const farmer = farmers.find((f) => f.phone === crop?.farmerId);
      return {
        ...offer,
        cropType: crop?.cropType || 'Unknown Crop',
        farmerContact: farmer ? `${farmer.name} (${farmer.phone})` : crop?.farmerId || 'Unknown',
        location: crop?.location || 'Unknown Location',
      };
    });
  }
}