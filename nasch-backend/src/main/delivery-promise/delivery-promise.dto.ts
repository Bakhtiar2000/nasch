import { IsOptional, IsUUID } from 'class-validator';

export class DeliveryPromiseQueryDto {
  @IsOptional()
  @IsUUID()
  variantId?: string;
}
