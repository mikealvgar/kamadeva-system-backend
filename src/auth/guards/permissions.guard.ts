import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator.js';
import type { TemporaryPermissionItem } from '../../users/dto/temporary-permission.dto.js';

interface RequestWithUser {
  user?: {
    roles?: string[];
    seccionesPermitidas?: string[];
    permisosTemporales?: TemporaryPermissionItem[];
  };
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredPermissions?.length) return true;

    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (!user) return false;

    if (user.roles?.includes('ADMIN')) return true;

    const permanent = new Set(user.seccionesPermitidas ?? []);
    const now = Date.now();
    const activeTemporary = new Set(
      (user.permisosTemporales ?? [])
        .filter((tp) => {
          const expiresAtMs = Date.parse(tp.expiresAt);
          return Number.isFinite(expiresAtMs) && expiresAtMs > now;
        })
        .map((tp) => tp.permission),
    );

    return requiredPermissions.every(
      (permission) =>
        permanent.has(permission) || activeTemporary.has(permission),
    );
  }
}
