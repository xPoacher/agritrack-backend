import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Buyer } from './buyer.entity';
import { Farmer } from './farmer.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { FarmerAuthService } from './farmer-auth.service';
import { FarmerAuthController } from './farmer-auth.controller';
import { SmsService } from '../sms/sms.service';
import { JwtAuthGuard } from '../common/auth.guard';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Buyer, Farmer]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'dev-secret-change-me',
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController, FarmerAuthController],
  providers: [AuthService, FarmerAuthService, SmsService, JwtAuthGuard],
  exports: [JwtModule, JwtAuthGuard, SmsService],
})
export class AuthModule {}