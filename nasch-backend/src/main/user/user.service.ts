import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { publicUser } from '../auth/public-user';
import { LocationService } from '../location/location.service';
import { changesAnything } from './address-book';
import {
  CreateAddressDto,
  UpdateAddressDto,
  UpdateProfileDto,
} from './user.dto';
import { UserRepository } from './user.repository';

const MAX_ADDRESSES = 20;

@Injectable()
export class UserService {
  constructor(
    private readonly repository: UserRepository,
    private readonly locations: LocationService,
  ) {}

  async me(id: string) {
    const user = await this.repository.findProfile(id);
    if (!user) throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    return publicUser(user);
  }

  async updateMe(id: string, dto: UpdateProfileDto) {
    return publicUser(await this.repository.updateProfile(id, dto));
  }

  addresses(userId: string) {
    return this.repository.listAddresses(userId);
  }

  async addAddress(userId: string, dto: CreateAddressDto) {
    if ((await this.repository.countLive(userId)) >= MAX_ADDRESSES) {
      throw new HttpException(
        `You can save up to ${MAX_ADDRESSES} addresses`,
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.locations.assertDeliverable(dto.thanaId);
    // The first address is the default.
    const isDefault =
      dto.isDefault ?? (await this.repository.countLive(userId)) === 0;
    return this.repository.saveAddress(userId, {
      ...this.fields(dto),
      isDefault,
    });
  }

  /** An edit never touches the old row: it is archived and a new one written (D-50). */
  async editAddress(userId: string, id: string, dto: UpdateAddressDto) {
    const current = await this.repository.findOwnAddress(userId, id);
    if (!current)
      throw new HttpException('Address not found', HttpStatus.NOT_FOUND);
    const next = this.fields(dto);
    if (!changesAnything(current, next) && dto.isDefault === undefined) {
      return (await this.repository.listAddresses(userId)).find(
        (a) => a.id === id,
      );
    }
    await this.locations.assertDeliverable(dto.thanaId);
    return this.repository.saveAddress(
      userId,
      { ...next, isDefault: dto.isDefault ?? current.isDefault },
      id,
    );
  }

  async removeAddress(userId: string, id: string) {
    if (!(await this.repository.archiveAddress(userId, id))) {
      throw new HttpException('Address not found', HttpStatus.NOT_FOUND);
    }
    return null;
  }

  private fields(dto: CreateAddressDto) {
    return {
      label: dto.label ?? 'Home',
      recipientName: dto.recipientName,
      phone: dto.phone,
      thanaId: dto.thanaId,
      area: dto.area ?? null,
      line1: dto.line1,
      landmark: dto.landmark ?? null,
      postalCode: dto.postalCode ?? null,
    };
  }
}
