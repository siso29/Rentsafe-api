import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
}

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
}

const PUBLIC_USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone?.trim() || null;
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    try {
      const user = await this.prisma.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email,
          phone,
          passwordHash,
          role: dto.role,
        },
        select: PUBLIC_USER_SELECT,
      });

      const accessToken = await this.signToken(user.id, user.email, user.role);
      return { user, accessToken };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An account with that email or phone already exists');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const record = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...PUBLIC_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!record) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(record.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user: PublicUser = {
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      role: record.role,
      createdAt: record.createdAt,
    };

    const accessToken = await this.signToken(user.id, user.email, user.role);
    return { user, accessToken };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) {
      throw new UnauthorizedException('Account not found');
    }
    return user;
  }

  private async signToken(
    sub: string,
    email: string,
    role: UserRole,
  ): Promise<string> {
    return this.jwtService.signAsync({ sub, email, role });
  }
}
