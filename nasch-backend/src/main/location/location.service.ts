import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { AuditService } from '../audit/audit.service';
import { isDeliverable } from './deliverable';
import { LocationRepository } from './location.repository';

@Injectable()
export class LocationService {
  constructor(
    private readonly repository: LocationRepository,
    private readonly audit: AuditService,
  ) {}

  divisions(countryCode = 'BD') {
    return this.repository.divisions(countryCode.toUpperCase());
  }
  districts(divisionId: string) {
    return this.repository.districts(divisionId);
  }
  async allDistricts() {
    return (await this.repository.allDistricts()).map((d) => ({
      id: d.id,
      name: d.name,
      nameBn: d.nameBn,
      isActive: d.isActive,
      division: d.division.name,
    }));
  }
  thanas(districtId: string) {
    return this.repository.thanas(districtId);
  }

  /** Throws a 400 unless this thana can take an address or an order. */
  async assertDeliverable(thanaId: string) {
    const thana = await this.repository.thanaChain(thanaId);
    if (!thana || !isDeliverable(thana)) {
      throw new HttpException(
        'We do not deliver to this area yet. Please choose another.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async setActive(
    level: 'division' | 'district' | 'thana',
    id: string,
    isActive: boolean,
  ) {
    const { count } = await this.repository.setActive(level, id, isActive);
    if (count === 0)
      throw new HttpException('Place not found', HttpStatus.NOT_FOUND);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: level,
      entityId: id,
      summary: `${level} ${isActive ? 'switched on' : 'switched off'} for delivery`,
      newValues: { isActive },
    });
    return null;
  }
}
