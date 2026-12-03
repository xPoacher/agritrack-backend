import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private smsClient: any = null;

  constructor() {
    const apiKey = process.env.AT_API_KEY;
    const username = process.env.AT_USERNAME || 'sandbox';
    if (apiKey) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const AfricasTalking = require('africastalking')({ apiKey, username });
      this.smsClient = AfricasTalking.SMS;
    }
  }

  async sendSms(to: string, message: string): Promise<void> {
    if (!this.smsClient) {
      this.logger.log(`[DEV SMS -> ${to}]: ${message}`);
      return;
    }
    try {
      await this.smsClient.send({ to: [to], message });
    } catch (err: any) {
      this.logger.error(`Failed to send SMS to ${to}: ${err?.message || err}`);
    }
  }
}