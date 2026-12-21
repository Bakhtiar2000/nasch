import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { scalarSelect } from './select-fields';

describe('scalarSelect', () => {
  it('selects the scalar columns asked for', () => {
    expect(scalarSelect(Prisma.ThanaScalarFieldEnum, ['id', 'name'])).toEqual({
      id: true,
      name: true,
    });
  });

  it('selects nothing special when no fields are asked for', () => {
    expect(
      scalarSelect(Prisma.ThanaScalarFieldEnum, undefined),
    ).toBeUndefined();
    expect(scalarSelect(Prisma.ThanaScalarFieldEnum, [])).toBeUndefined();
  });

  // Each of these was reachable anonymously: a relation named in `fields`
  // became "include every row of it".
  it.each([
    [Prisma.ThanaScalarFieldEnum, 'addresses'],
    [Prisma.AddressScalarFieldEnum, 'user'],
    [Prisma.CountryScalarFieldEnum, 'divisions'],
  ])('refuses a relation (%#: %s)', (columns, relation) => {
    expect(() => scalarSelect(columns, ['id', relation])).toThrow(
      BadRequestException,
    );
  });

  it('refuses an excluded scalar', () => {
    expect(() =>
      scalarSelect(
        Prisma.UserScalarFieldEnum,
        ['email', 'password'],
        ['password'],
      ),
    ).toThrow(BadRequestException);
  });
});
