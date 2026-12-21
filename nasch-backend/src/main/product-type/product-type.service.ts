import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttributeKind, AuditAction } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import {
  CreateAttributeDto,
  OptionDto,
  SaveProductTypeDto,
  UpdateAttributeDto,
} from './product-type.dto';
import { ProductTypeRepository } from './product-type.repository';

@Injectable()
export class ProductTypeService {
  constructor(
    private readonly repo: ProductTypeRepository,
    private readonly audit: AuditService,
  ) {}

  attributes() {
    return this.repo.attributes();
  }

  async createAttribute(dto: CreateAttributeDto) {
    if (await this.repo.attributeByKey(dto.key))
      throw new ConflictException('An attribute with that key exists');
    if (dto.isMulti && dto.kind !== AttributeKind.SELECT)
      throw new BadRequestException(
        'Only option lists can allow several values',
      );
    const row = await this.repo.createAttribute({
      key: dto.key,
      name: dto.name.trim(),
      nameBn: dto.nameBn?.trim() || null,
      kind: dto.kind,
      role: dto.role,
      isMulti: dto.isMulti ?? false,
      unit: dto.unit?.trim() || null,
    });
    await this.audit.record({
      entityType: 'Attribute',
      entityId: row.id,
      action: AuditAction.CREATE,
      summary: `Attribute "${row.key}" created`,
    });
    return row;
  }

  async updateAttribute(id: string, dto: UpdateAttributeDto) {
    if (!(await this.repo.attribute(id)))
      throw new NotFoundException('Attribute not found');
    // key, kind and role are fixed once created: products depend on their shape.
    return this.repo.updateAttribute(id, {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.nameBn !== undefined && { nameBn: dto.nameBn?.trim() || null }),
      ...(dto.unit !== undefined && { unit: dto.unit?.trim() || null }),
    });
  }

  async addOption(attributeId: string, dto: OptionDto) {
    const attr = await this.repo.attribute(attributeId);
    if (!attr) throw new NotFoundException('Attribute not found');
    if (attr.kind !== AttributeKind.SELECT)
      throw new BadRequestException('Only option-list attributes have options');
    if (await this.repo.optionByValue(attributeId, dto.value))
      throw new ConflictException('That option already exists');
    return this.repo.createOption({
      attributeId,
      value: dto.value,
      label: dto.label.trim(),
      labelBn: dto.labelBn?.trim() || null,
      sortOrder: dto.sortOrder ?? attr.options.length,
    });
  }

  async updateOption(id: string, dto: Partial<OptionDto>) {
    if (!(await this.repo.option(id)))
      throw new NotFoundException('Option not found');
    // The code (`value`) never changes: filters and URLs use it.
    return this.repo.updateOption(id, {
      ...(dto.label !== undefined && { label: dto.label.trim() }),
      ...(dto.labelBn !== undefined && {
        labelBn: dto.labelBn?.trim() || null,
      }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
    });
  }

  async removeOption(id: string) {
    if (!(await this.repo.option(id)))
      throw new NotFoundException('Option not found');
    if (await this.repo.optionInUse(id))
      throw new ConflictException(
        'This option is used by products or variants',
      );
    await this.repo.deleteOption(id);
  }

  types() {
    return this.repo.types();
  }

  async saveType(id: string | null, dto: SaveProductTypeDto) {
    const name = dto.name.trim();
    const clash = await this.repo.typeByName(name);
    if (clash && clash.id !== id)
      throw new ConflictException('A product type with that name exists');
    if (id && !(await this.repo.type(id)))
      throw new NotFoundException('Product type not found');

    const ids = dto.attributes.map((a) => a.attributeId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('An attribute can be listed once');
    const found = await this.repo.attributesByIds(ids);
    if (found.length !== ids.length)
      throw new BadRequestException('Unknown attribute');

    const row = await this.repo.saveType(
      id,
      {
        name,
        nameBn: dto.nameBn?.trim() || null,
        isActive: dto.isActive ?? true,
      },
      dto.attributes.map((a) => ({
        attributeId: a.attributeId,
        isRequired: a.isRequired ?? false,
        isFilterable: a.isFilterable ?? true,
      })),
    );
    await this.audit.record({
      entityType: 'ProductType',
      entityId: row.id,
      action: id ? AuditAction.UPDATE : AuditAction.CREATE,
      summary: `Product type "${row.name}" ${id ? 'updated' : 'created'}`,
    });
    return row;
  }

  async removeType(id: string) {
    const row = await this.repo.type(id);
    if (!row) throw new NotFoundException('Product type not found');
    if (await this.repo.productsOfType(id))
      throw new ConflictException('Products use this type; hide it instead');
    await this.repo.deleteType(id);
    await this.audit.record({
      entityType: 'ProductType',
      entityId: id,
      action: AuditAction.DELETE,
      summary: `Product type "${row.name}" deleted`,
    });
  }
}
