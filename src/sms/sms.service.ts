import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private smsClient: any = null;
  private readonly isSandbox: boolean;

  constructor() {
    const apiKey = process.env.AT_API_KEY;
    const username = process.env.AT_USERNAME || 'sandbox';
    this.isSandbox = !apiKey || username === 'sandbox';
    if (apiKey) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const AfricasTalking = require('africastalking')({ apiKey, username });
      this.smsClient = AfricasTalking.SMS;
    }
  }

  async sendSms(to: string, message: string): Promise<{ deliveredLive: boolean }> {
    if (!this.smsClient) {
      this.logger.log(`[DEV SMS -> ${to}]: ${message}`);
      return { deliveredLive: false };
    }
    try {
      const res = await this.smsClient.send({ to: [to], message });
      this.logger.log(`AT SMS response for ${to}: ${JSON.stringify(res)}`);
      return { deliveredLive: !this.isSandbox };
    } catch (err: any) {
      this.logger.error(`Failed to send SMS to ${to}: ${err?.message || err}`);
      return { deliveredLive: false };
    }
  }
}
