import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Farmer } from '../auth/farmer.entity';
import { CropCycle } from '../crop-cycle.entity';
import { Offer } from '../sync/offer.entity';
import { normalizeKenyanPhone } from '../common/phone.util';

@Injectable()
export class UssdService {
  constructor(
    @InjectRepository(Farmer) private readonly farmerRepo: Repository<Farmer>,
    @InjectRepository(CropCycle) private readonly cropRepo: Repository<CropCycle>,
    @InjectRepository(Offer) private readonly offerRepo: Repository<Offer>,
  ) {}

  async handleSession(phoneNumber: string, text: string): Promise<string> {
    let phone: string;
    try {
      phone = normalizeKenyanPhone(phoneNumber);
    } catch {
      return 'END Invalid phone number format.';
    }

    const farmer = await this.farmerRepo.findOne({ where: { phone } });
    if (!farmer) {
      return 'END Number not registered on AgriTrack. Please register in the mobile app.';
    }

    const parts = (text || '').split('*').filter(Boolean);

    if (parts.length === 0) {
      return `CON Welcome ${farmer.name} to AgriTrack\n1. View Active Crops\n2. Mark Crop Harvested\n3. View Pending Offers`;
    }

    if (parts[0] === '1') {
      const crops = await this.cropRepo.find({ where: { farmerId: phone } });
      if (!crops.length) return 'END You have no logged crops.';
      const lines = crops.slice(0, 5).map((c, i) => `${i + 1}. ${c.cropType} (${c.harvestStatus})`);
      return `END Your Crops:\n${lines.join('\n')}`;
    }

    if (parts[0] === '2') {
      const planted = await this.cropRepo.find({ where: { farmerId: phone, harvestStatus: 'Planted' } });
      if (!planted.length) return 'END No planted crops waiting for harvest.';
      if (parts.length === 1) {
        const list = planted.slice(0, 5).map((c, i) => `${i + 1}. ${c.cropType} (${c.expectedYield}kg)`);
        return `CON Select harvested crop:\n${list.join('\n')}`;
      }
      const idx = Number(parts[1]) - 1;
      const chosen = planted[idx];
      if (!chosen) return 'END Invalid crop selection.';
      chosen.harvestStatus = 'Harvested';
      chosen.quantityAvailable = chosen.expectedYield;
      chosen.lastModified = Date.now();
      await this.cropRepo.save(chosen);
      return `END ${chosen.cropType} marked Harvested (${chosen.quantityAvailable}kg available).`;
    }

    if (parts[0] === '3') {
      const crops = await this.cropRepo.find({ where: { farmerId: phone } });
      const cropIds = crops.map((c) => c.id);
      if (!cropIds.length) return 'END No pending offers found.';
      const pending = await this.offerRepo.find({ where: { cropId: In(cropIds), status: 'Pending' } });
      if (!pending.length) return 'END No pending buyer offers.';

      if (parts.length === 1) {
        const list = pending.slice(0, 5).map((o, i) => {
          const crop = crops.find((c) => c.id === o.cropId);
          return `${i + 1}. ${o.companyName}: KES ${o.offeredPricePerKg}/kg (${crop?.cropType || 'Crop'})`;
        });
        return `CON Pending Offers:\n${list.join('\n')}`;
      }

      const offerIdx = Number(parts[1]) - 1;
      const offer = pending[offerIdx];
      if (!offer) return 'END Invalid offer selection.';

      if (parts.length === 2) {
        return `CON ${offer.companyName} @ KES ${offer.offeredPricePerKg}/kg\n1. Accept Offer\n2. Reject Offer`;
      }

      if (parts[2] === '1') {
        offer.status = 'Accepted via USSD';
        await this.offerRepo.save(offer);
        return `END Offer from ${offer.companyName} ACCEPTED.`;
      }
      if (parts[2] === '2') {
        offer.status = 'Rejected via USSD';
        await this.offerRepo.save(offer);
        return `END Offer from ${offer.companyName} REJECTED.`;
      }
      return 'END Invalid choice.';
    }

    return 'END Invalid menu option.';
  }
}