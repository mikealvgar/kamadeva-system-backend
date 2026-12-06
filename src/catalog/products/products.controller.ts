import type {} from 'multer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  HttpCode,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { PermissionsGuard } from '../../auth/guards/permissions.guard.js';
import type { AuthUser } from '../../auth/types/auth-user.type.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ListProductsDto } from './dto/list-products.dto.js';
import { ProductDto } from './dto/product.dto.js';
import { InventoryMovementDto } from './dto/inventory-movement.dto.js';
import { ProductsService } from './products.service.js';
import { ProductImageSizeFilter } from './product-image-size.filter.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';

const imageLimit = 5 * 1024 * 1024;
const imageTypes = /^image\/(jpeg|png|webp)$/;

@ApiTags('productos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token inválido o usuario inactivo' })
@ApiForbiddenResponse({ description: 'Permisos insuficientes' })
@ApiBadRequestResponse({
  description: 'Datos, query, UUID o archivo inválidos',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('productos')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  @Roles('ADMIN')
  @ApiCreatedResponse({ type: ProductDto })
  @ApiNotFoundResponse({ description: 'Categoría inexistente' })
  @ApiConflictResponse({ description: 'El SKU o código de barras ya existe' })
  create(
    @Body() dto: CreateProductDto,
    @Req() req: { user: AuthUser },
  ): Promise<ProductDto> {
    return this.products.create(dto, req.user.id);
  }

  @Get()
  @Roles('ADMIN', 'VENDEDOR')
  @ApiOkResponse({ type: PaginatedResponseDto })
  findAll(@Query() query: ListProductsDto): Promise<PaginatedResponseDto<ProductDto>> {
    return this.products.findAll(query);
  }

  @Get(':id')
  @Roles('ADMIN', 'VENDEDOR')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: ProductDto })
  @ApiNotFoundResponse({ description: 'Producto inexistente' })
  findById(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<ProductDto> {
    return this.products.findById(id);
  }

  @Get(':id/movimientos')
  @Roles('ADMIN', 'VENDEDOR')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PaginatedResponseDto })
  @ApiNotFoundResponse({ description: 'Producto inexistente' })
  movements(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<InventoryMovementDto>> {
    return this.products.movements(id, query);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: ProductDto })
  @ApiNotFoundResponse({ description: 'Producto o categoría inexistente' })
  @ApiConflictResponse({ description: 'El SKU o código de barras ya existe' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateProductDto,
    @Req() req: { user: AuthUser },
  ): Promise<ProductDto> {
    return this.products.update(id, dto, req.user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMIN')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Producto desactivado' })
  @ApiNotFoundResponse({ description: 'Producto inexistente' })
  delete(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<void> {
    return this.products.delete(id);
  }

  @Post(':id/image')
  @HttpCode(200)
  @Roles('ADMIN', 'VENDEDOR')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('products.edit_image')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'JPEG, PNG o WebP; hasta 5 MB',
        },
      },
    },
  })
  @ApiOkResponse({ type: ProductDto })
  @ApiNotFoundResponse({ description: 'Producto inexistente' })
  @ApiBadGatewayResponse({ description: 'No se pudo subir la imagen' })
  @UseFilters(ProductImageSizeFilter)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'image', maxCount: 1 },
        { name: 'imagen', maxCount: 1 },
      ],
      {
        limits: { fileSize: imageLimit + 1, files: 1, fields: 0 },
        fileFilter: (_request, file, callback) => {
          if (!imageTypes.test(file.mimetype))
            return callback(
              new BadRequestException('Formato de imagen inválido'),
              false,
            );
          callback(null, true);
        },
      },
    ),
  )
  async uploadImage(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UploadedFiles()
    files?: {
      file?: Express.Multer.File[];
      image?: Express.Multer.File[];
      imagen?: Express.Multer.File[];
    },
  ): Promise<ProductDto> {
    const rawFile = files?.file?.[0] ?? files?.image?.[0] ?? files?.imagen?.[0];
    const file = (await new ParseFilePipe({
      validators: [
        // MaxFileSizeValidator is exclusive; this accepts exactly 5 MiB.
        new MaxFileSizeValidator({ maxSize: imageLimit + 1 }),
        new FileTypeValidator({
          fileType: imageTypes,
          overrideMimeType: true,
        }),
      ],
    }).transform(rawFile)) as Express.Multer.File;
    return this.products.uploadImage(id, file.buffer, file.mimetype);
  }
}
