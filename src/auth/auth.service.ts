import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { Buyer } from './buyer.entity';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(Buyer) private readonly buyerRepo: Repository<Buyer>,
    private readonly jwtService: JwtService,
  ) {}

  private async sendEmailCode(email: string, subject: string, code: string) {
    const apiKey = process.env.BREVO_API_KEY?.trim();
    const senderEmail = process.env.EMAIL_USER?.trim();

    if (!apiKey || !senderEmail) {
      this.logger.log(`[DEV EMAIL -> ${email}] ${subject}: ${code}`);
      return;
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: 'AgriTrack Portal', email: senderEmail },
        to: [{ email }],
        subject,
        textContent: `Your AgriTrack verification code is: ${code}\nThis code expires in 10 minutes.`,
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      this.logger.error(`Failed to send email to ${email}: ${res.status} ${detail}`);
      throw new BadRequestException(`Failed to send verification email (${res.status}).`);
    }
  }

  private resolveRole(email: string, currentRole?: string): string {
    const admins = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (admins.includes(email.toLowerCase())) return 'admin';
    return currentRole || 'buyer';
  }

  async register(rawEmail: string, password: string, companyName: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !password || !companyName?.trim()) {
      throw new BadRequestException('Email, password, and company name are required.');
    }

    const existing = await this.buyerRepo.findOne({ where: { email } });
    if (existing && existing.isVerified) {
      throw new ConflictException('An account with this email already exists.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const code = randomInt(100000, 1000000).toString();
    const codeExpiresAt = String(Date.now() + 10 * 60 * 1000);
    const role = this.resolveRole(email, existing?.role);

    const buyer = existing
      ? Object.assign(existing, {
          password: hashedPassword,
          companyName: companyName.trim(),
          role,
          verificationCode: code,
          codeExpiresAt,
        })
      : this.buyerRepo.create({
          email,
          password: hashedPassword,
          companyName: companyName.trim(),
          role,
          isVerified: false,
          verificationCode: code,
          codeExpiresAt,
        });

    await this.buyerRepo.save(buyer);
    await this.sendEmailCode(email, 'AgriTrack Account Verification Code', code);

    return { ok: true, message: 'Verification code sent to email.' };
  }

  async verifyRegistration(rawEmail: string, code: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    const buyer = await this.buyerRepo.findOne({ where: { email } });
    if (!buyer || !buyer.verificationCode) {
      throw new BadRequestException('No pending registration found.');
    }
    if (!buyer.codeExpiresAt || Number(buyer.codeExpiresAt) < Date.now()) {
      throw new BadRequestException('Verification code expired.');
    }
    if (buyer.verificationCode !== String(code).trim()) {
      throw new BadRequestException('Invalid verification code.');
    }

    buyer.isVerified = true;
    buyer.verificationCode = null;
    buyer.codeExpiresAt = null;
    await this.buyerRepo.save(buyer);

    return { ok: true, message: 'Account verified successfully.' };
  }

  async login(rawEmail: string, password: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    const buyer = await this.buyerRepo.findOne({ where: { email } });
    if (!buyer) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (!buyer.isVerified) {
      throw new UnauthorizedException('Account is not verified yet.');
    }

    const passwordValid = await bcrypt.compare(password, buyer.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const code = randomInt(100000, 1000000).toString();
    buyer.verificationCode = code;
    buyer.codeExpiresAt = String(Date.now() + 10 * 60 * 1000);
    await this.buyerRepo.save(buyer);

    await this.sendEmailCode(email, 'AgriTrack Login Security Code', code);

    return { requires2FA: true };
  }

  async verifyLogin(rawEmail: string, code: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    const buyer = await this.buyerRepo.findOne({ where: { email } });
    if (!buyer || !buyer.verificationCode) {
      throw new UnauthorizedException('No active login challenge.');
    }
    if (!buyer.codeExpiresAt || Number(buyer.codeExpiresAt) < Date.now()) {
      throw new UnauthorizedException('Login code expired.');
    }
    if (buyer.verificationCode !== String(code).trim()) {
      throw new UnauthorizedException('Invalid login code.');
    }

    const role = this.resolveRole(email, buyer.role);
    buyer.role = role;
    buyer.verificationCode = null;
    buyer.codeExpiresAt = null;
    await this.buyerRepo.save(buyer);

    const access_token = this.jwtService.sign({
      sub: buyer.id,
      email: buyer.email,
      companyName: buyer.companyName,
      role,
    });

    return {
      access_token,
      companyName: buyer.companyName,
      role,
    };
  }

  async forgotPassword(rawEmail: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Email is required.');
    }

    const buyer = await this.buyerRepo.findOne({ where: { email } });
    if (!buyer || !buyer.isVerified) {
      throw new BadRequestException('No verified account found with this email.');
    }

    const code = randomInt(100000, 1000000).toString();
    buyer.verificationCode = code;
    buyer.codeExpiresAt = String(Date.now() + 10 * 60 * 1000);
    await this.buyerRepo.save(buyer);

    await this.sendEmailCode(email, 'AgriTrack Password Reset Code', code);

    return { ok: true, message: 'Password reset code sent to your email.' };
  }

  async resetPassword(rawEmail: string, code: string, newPassword: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !code?.trim() || !newPassword || newPassword.length < 6) {
      throw new BadRequestException('Email, reset code, and a new password (min 6 chars) are required.');
    }

    const buyer = await this.buyerRepo.findOne({ where: { email } });
    if (!buyer || !buyer.verificationCode) {
      throw new BadRequestException('No active password reset request found.');
    }
    if (!buyer.codeExpiresAt || Number(buyer.codeExpiresAt) < Date.now()) {
      throw new BadRequestException('Reset code expired.');
    }
    if (buyer.verificationCode !== String(code).trim()) {
      throw new BadRequestException('Invalid reset code.');
    }

    buyer.password = await bcrypt.hash(newPassword, 10);
    buyer.verificationCode = null;
    buyer.codeExpiresAt = null;
    await this.buyerRepo.save(buyer);

    return { ok: true, message: 'Password updated successfully. You can now log in.' };
  }
}
