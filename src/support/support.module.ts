import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupportTicket } from './support-ticket.entity';
import { SupportService } from './support.service';
import { SupportController } from './support.controller';
import { CropCycle } from '../crop-cycle.entity';
import { Offer } from '../sync/offer.entity';
import { Farmer } from '../auth/farmer.entity';
import { Buyer } from '../auth/buyer.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SupportTicket, CropCycle, Offer, Farmer, Buyer])],
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
