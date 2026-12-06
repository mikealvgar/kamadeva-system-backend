import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../users/users.service.js';
import { JwtPayload } from '../types/jwt-payload.type.js';
import { isUUID } from 'class-validator';
import { isRoleName } from '../../roles/role-names.js';
import {
  normalizeAllowedSections,
  normalizeTemporaryPermissions,
} from '../../users/dto/temporary-permission.dto.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const secret = configService.get<string>('JWT_ACCESS_SECRET');

    if (!secret) {
      throw new Error('JWT_ACCESS_SECRET is not defined');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secret,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload) {
    if (
      !payload ||
      !isUUID(payload.sub) ||
      typeof payload.email !== 'string' ||
      !Array.isArray(payload.roles)
    ) {
      throw new UnauthorizedException('Usuario no autorizado');
    }
    const user = await this.usersService.findById(payload.sub);

    if (!user || !user.activo) {
      throw new UnauthorizedException('Usuario no autorizado');
    }

    const rolNombre =
      user.rol?.activo && isRoleName(user.rol.nombre) ? user.rol.nombre : null;
    const roles = rolNombre ? [rolNombre] : [];

    return {
      id: user.id,
      email: user.email,
      name: user.nombre,
      nombre: user.nombre,
      rol: rolNombre,
      roles,
      hasAdmin: roles.includes('ADMIN'),
      seccionesPermitidas: normalizeAllowedSections(user.seccionesPermitidas),
      permisosTemporales: normalizeTemporaryPermissions(
        user.permisosTemporales,
      ),
    };
  }
}
