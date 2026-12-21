import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PostalCode, POSTCODE_MESSAGE, normalisePostcode } from './postcode';

class WithPostcode {
  @PostalCode()
  postalCode?: string;
}

async function check(postalCode: unknown) {
  const dto = plainToInstance(WithPostcode, { postalCode });
  const errors = await validate(dto);
  return {
    value: dto.postalCode,
    messages: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
}

describe('postal codes (Module 05)', () => {
  it('accepts four digits as text', async () => {
    expect(await check('1212')).toEqual({ value: '1212', messages: [] });
  });

  it('keeps a leading zero, which the old integer column could not', async () => {
    expect(await check('0123')).toEqual({ value: '0123', messages: [] });
  });

  it('accepts a number from an older client as its digits', async () => {
    expect(await check(4000)).toEqual({ value: '4000', messages: [] });
  });

  it('treats blank as none', async () => {
    expect(await check('  ')).toEqual({ value: undefined, messages: [] });
    expect(await check(undefined)).toEqual({ value: undefined, messages: [] });
  });

  it.each(['12', '12345', '12a4', 'Dhaka'])('refuses %p', async (code) => {
    expect((await check(code)).messages).toEqual([POSTCODE_MESSAGE]);
  });

  it('trims what it keeps', () => {
    expect(normalisePostcode(' 1207 ')).toBe('1207');
  });
});
