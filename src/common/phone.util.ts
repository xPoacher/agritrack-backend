import { BadRequestException } from '@nestjs/common';

export function normalizeKenyanPhone(raw: string): string {
  const digits = (raw || '').replace(/[\s\-()]/g, '');
  if (/^\+254[17]\d{8}$/.test(digits)) return digits;
  if (/^254[17]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^0[17]\d{8}$/.test(digits)) return `+254${digits.slice(1)}`;
  throw new BadRequestException('Enter a valid Kenyan phone number (e.g. 0712345678).');
}