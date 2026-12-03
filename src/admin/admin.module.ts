import { Controller, Get, Module, UseGuards } from '@nestjs/common';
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
      this.farmerRepo.find(),
      this.buyerRepo.find(),
      this.cropRepo.find(),
      this.offerRepo.find(),
    ]);
    return {
      counts: {
        farmers: farmers.length,
        buyers: buyers.length,
        crops: crops.length,
        offers: offers.length,
        acceptedOffers: offers.filter((o) => o.status.startsWith('Accepted')).length,
      },
      recentCrops: crops.slice(-10).reverse(),
      recentOffers: offers.slice(-10).reverse(),
    };
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Farmer, Buyer, CropCycle, Offer]), AuthModule],
  controllers: [AdminController],
})
export class AdminModule {}