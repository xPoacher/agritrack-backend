import { Body, Controller, Post } from '@nestjs/common';
import { FarmerAuthService } from './farmer-auth.service';

@Controller('auth/farmer')
export class FarmerAuthController {
  constructor(private readonly farmerAuthService: FarmerAuthService) {}

  @Post('request-otp')
  requestOtp(@Body() body: { phone: string; name: string; location?: string }) {
    return this.farmerAuthService.requestOtp(body.phone, body.name, body.location);
  }

  @Post('verify-otp')
  verifyOtp(@Body() body: { phone: string; code: string }) {
    return this.farmerAuthService.verifyOtp(body.phone, body.code);
  }
}