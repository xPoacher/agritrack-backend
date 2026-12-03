import { Body, Controller, Header, Post, Query, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { UssdService } from './ussd.service';

@SkipThrottle()
@Controller('ussd')
export class UssdController {
  constructor(private readonly ussdService: UssdService) {}

  @Post()
  @Header('Content-Type', 'text/plain')
  async handleUssd(
    @Query('key') key: string,
    @Body() body: { phoneNumber: string; text: string },
  ): Promise<string> {
    const expectedKey = process.env.USSD_WEBHOOK_KEY;
    if (expectedKey && key !== expectedKey) {
      throw new UnauthorizedException('Invalid USSD webhook key');
    }
    return this.ussdService.handleSession(body.phoneNumber, body.text);
  }
}