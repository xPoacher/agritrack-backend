import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Farmer } from '../auth/farmer.entity';
import { Buyer } from '../auth/buyer.entity';
import { CropCycle } from '../crop-cycle.entity';
import { Offer } from '../sync/offer.entity';
import { JwtAuthGuard, Roles } from '../common/auth.guard';
import { AuthModule } from '../auth/auth.module';

@Controller('admin')
@UseGuards(JwtAuthGuard)
export class AdminController {
  constructor(
    @InjectRepository(Farmer) private readonly farmerRepo: Repository<Farmer>,
    @InjectRepository(Buyer) private readonly buyerRepo: Repository<Buyer>,
    @InjectRepository(CropCycle) private readonly cropRepo: Repository<CropCycle>,
    @InjectRepository(Offer) private readonly offerRepo: Repository<Offer>,
  ) {}

  @Get('overview')
  @Roles('admin')
  async getOverview() {
    const [farmers, buyers, crops, offers] = await Promise.all([
      this.farmerRepo.find({ order: { createdAt: 'DESC' } }),
      this.buyerRepo.find({ order: { createdAt: 'DESC' } }),
      this.cropRepo.find({ order: { createdAt: 'DESC' } }),
      this.offerRepo.find({ order: { createdAt: 'DESC' } }),
    ]);

    return {
      counts: {
        farmers: farmers.length,
        buyers: buyers.length,
        crops: crops.length,
        offers: offers.length,
        acceptedOffers: offers.filter((o) => o.status.startsWith('Accepted')).length,
      },
      buyers: buyers.map(({ password, verificationCode, codeExpiresAt, ...safe }) => safe),
      farmers: farmers.map(({ otpCode, otpExpiresAt, ...safe }) => safe),
      recentCrops: crops.slice(0, 25),
      recentOffers: offers.slice(0, 25),
    };
  }

  @Patch('buyers/:id/verify')
  @Roles('admin')
  async toggleBuyerVerification(@Param('id') id: string, @Body() body: { isVerified: boolean }) {
    const buyer = await this.buyerRepo.findOne({ where: { id } });
    if (!buyer) throw new NotFoundException('Buyer not found');
    buyer.isVerified = Boolean(body.isVerified);
    await this.buyerRepo.save(buyer);
    return { ok: true, id: buyer.id, isVerified: buyer.isVerified };
  }

  @Patch('buyers/:id/role')
  @Roles('admin')
  async updateBuyerRole(@Param('id') id: string, @Body() body: { role: 'buyer' | 'admin' }) {
    if (!['buyer', 'admin'].includes(body.role)) {
      throw new BadRequestException('Role must be buyer or admin');
    }
    const buyer = await this.buyerRepo.findOne({ where: { id } });
    if (!buyer) throw new NotFoundException('Buyer not found');
    buyer.role = body.role;
    await this.buyerRepo.save(buyer);
    return { ok: true, id: buyer.id, role: buyer.role };
  }

  @Patch('offers/:id/status')
  @Roles('admin')
  async updateOfferStatus(@Param('id') id: string, @Body() body: { status: string }) {
    const allowed = ['Pending', 'Accepted', 'Rejected'];
    if (!allowed.includes(body.status)) {
      throw new BadRequestException('Status must be Pending, Accepted, or Rejected');
    }
    const offer = await this.offerRepo.findOne({ where: { id } });
    if (!offer) throw new NotFoundException('Offer not found');
    offer.status = body.status;
    await this.offerRepo.save(offer);
    return { ok: true, id: offer.id, status: offer.status };
  }

  @Delete('crops/:id')
  @Roles('admin')
  async removeCrop(@Param('id') id: string) {
    const crop = await this.cropRepo.findOne({ where: { id } });
    if (!crop) throw new NotFoundException('Crop lot not found');
    await this.cropRepo.remove(crop);
    return { ok: true, id };
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Farmer, Buyer, CropCycle, Offer]), AuthModule],
  controllers: [AdminController],
})
export class AdminModule {}
