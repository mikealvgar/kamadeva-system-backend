import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { RequirePermissions } from '../decorators/require-permissions.decorator.js';
import { PermissionsGuard } from './permissions.guard.js';
import type { TemporaryPermissionItem } from '../../users/dto/temporary-permission.dto.js';

class TestProductsController {
  @RequirePermissions('products.edit_image')
  uploadImage() {}

  openRoute() {}
}

interface MockUser {
  roles?: string[];
  seccionesPermitidas?: string[];
  permisosTemporales?: TemporaryPermissionItem[];
}

const createContext = (handler: Function, user?: MockUser) =>
  ({
    getClass: () => TestProductsController,
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('PermissionsGuard', () => {
  const guard = new PermissionsGuard(new Reflector());

  it('allows routes without @RequirePermissions metadata', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.openRoute, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: [],
          permisosTemporales: [],
        }),
      ),
    ).toBe(true);
  });

  it('allows ADMIN without explicit granular permission', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['ADMIN'],
          seccionesPermitidas: [],
          permisosTemporales: [],
        }),
      ),
    ).toBe(true);
  });

  it('allows VENDEDOR with permanent products.edit_image permission', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: ['products.view', 'products.edit_image'],
          permisosTemporales: [],
        }),
      ),
    ).toBe(true);
  });

  it('allows VENDEDOR with active temporary products.edit_image permission', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: ['products.view'],
          permisosTemporales: [
            { permission: 'products.edit_image', expiresAt: future },
          ],
        }),
      ),
    ).toBe(true);
  });

  it('rejects VENDEDOR with expired temporary products.edit_image permission', () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: ['products.view'],
          permisosTemporales: [
            { permission: 'products.edit_image', expiresAt: past },
          ],
        }),
      ),
    ).toBe(false);
  });

  it('rejects VENDEDOR with invalid expiresAt date', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: ['products.view'],
          permisosTemporales: [
            { permission: 'products.edit_image', expiresAt: 'not-a-date' },
          ],
        }),
      ),
    ).toBe(false);
  });

  it('rejects VENDEDOR without products.edit_image permission', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, {
          roles: ['VENDEDOR'],
          seccionesPermitidas: ['products.view', 'products.edit_info'],
          permisosTemporales: [],
        }),
      ),
    ).toBe(false);
  });

  it('rejects when request has no user', () => {
    expect(
      guard.canActivate(
        createContext(TestProductsController.prototype.uploadImage, undefined),
      ),
    ).toBe(false);
  });
});
