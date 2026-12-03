import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: { email: string; password: string; companyName: string }) {
    return this.authService.register(body.email, body.password, body.companyName);
  }

  @Post('verify-registration')
  verifyRegistration(@Body() body: { email: string; code: string }) {
    return this.authService.verifyRegistration(body.email, body.code);
  }

  @Post('login')
  login(@Body() body: { email: string; password: string }) {
    return this.authService.login(body.email, body.password);
  }

  @Post('verify-login')
  verifyLogin(@Body() body: { email: string; code: string }) {
    return this.authService.verifyLogin(body.email, body.code);
  }
}