import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CropCycle } from './crop-cycle.entity';
import { SyncController } from './sync/sync.controller';
import { SyncService } from './sync/sync.service';
import { AuthModule } from './auth/auth.module';
import { Buyer } from './auth/buyer.entity';
import { Farmer } from './auth/farmer.entity';
import { Offer } from './sync/offer.entity';
import { UssdController } from './ussd/ussd.controller';
import { UssdService } from './ussd/ussd.service';
import { AdminModule } from './admin/admin.module';
import { Payment } from './payments/payment.entity';
import { PaymentsModule } from './payments/payments.module';
import { SupportTicket } from './support/support-ticket.entity';
import { SupportModule } from './support/support.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 30 }]),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'true',
      extra: process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : undefined,
      entities: [CropCycle, Buyer, Farmer, Offer, Payment, SupportTicket],
      synchronize: process.env.DB_SYNC === 'true',
    }),
    TypeOrmModule.forFeature([CropCycle, Offer, Farmer, Payment]),
    AuthModule,
    AdminModule,
    PaymentsModule,
    SupportModule,
  ],
  controllers: [SyncController, UssdController],
  providers: [
    SyncService,
    UssdService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}