import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'crypto';
import { Farmer } from './farmer.entity';
import { normalizeKenyanPhone } from '../common/phone.util';
import { SmsService } from '../sms/sms.service';

@Injectable()
export class FarmerAuthService {
  constructor(
    @InjectRepository(Farmer) private readonly farmerRepo: Repository<Farmer>,
    private readonly jwtService: JwtService,
    private readonly smsService: SmsService,
  ) {}

  async requestOtp(rawPhone: string, name: string, location?: string) {
    const phone = normalizeKenyanPhone(rawPhone);
    const code = randomInt(100000, 1000000).toString();
    const expiresAt = String(Date.now() + 10 * 60 * 1000);

    let farmer = await this.farmerRepo.findOne({ where: { phone } });
    if (!farmer) {
      farmer = this.farmerRepo.create({
        phone,
        name: name?.trim() || 'Farmer',
        location: location?.trim() || 'Nyeri Central Ward',
      });
    } else {
      if (name?.trim()) farmer.name = name.trim();
      if (location?.trim()) farmer.location = location.trim();
    }

    farmer.otpCode = code;
    farmer.otpExpiresAt = expiresAt;
    farmer.otpAttempts = 0;
    await this.farmerRepo.save(farmer);

    const smsResult = await this.smsService.sendSms(
      phone,
      `AgriTrack verification code: ${code}. Expires in 10 minutes.`
    );

    return {
      ok: true,
      phone,
      ...(smsResult.deliveredLive ? {} : { devCode: code }),
    };
  }

  async verifyOtp(rawPhone: string, code: string) {
    const phone = normalizeKenyanPhone(rawPhone);
    const farmer = await this.farmerRepo.findOne({ where: { phone } });
    if (!farmer || !farmer.otpCode) {
      throw new BadRequestException('No active verification code. Request a new code.');
    }
    if (farmer.otpAttempts >= 5) {
      throw new HttpException('Too many failed attempts. Request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!farmer.otpExpiresAt || Number(farmer.otpExpiresAt) < Date.now()) {
      throw new BadRequestException('Code expired. Please request a new one.');
    }
    if (farmer.otpCode !== String(code).trim()) {
      farmer.otpAttempts += 1;
      await this.farmerRepo.save(farmer);
      throw new BadRequestException('Invalid verification code.');
    }

    farmer.otpCode = null;
    farmer.otpExpiresAt = null;
    farmer.otpAttempts = 0;
    await this.farmerRepo.save(farmer);

    const access_token = this.jwtService.sign(
      { sub: farmer.phone, phone: farmer.phone, role: 'farmer' },
      { expiresIn: '30d' }
    );

    return {
      access_token,
      farmer: { phone: farmer.phone, name: farmer.name, location: farmer.location },
    };
  }
}