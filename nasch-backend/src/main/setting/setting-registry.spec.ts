import { parseStored, validateSettingValue } from './setting-registry';

describe('text setting formats', () => {
  it('takes an https profile address, or nothing', () => {
    expect(
      validateSettingValue('social.instagram', 'https://instagram.com/nasch'),
    ).toBeNull();
    expect(validateSettingValue('social.instagram', '')).toBeNull();
    expect(
      validateSettingValue('social.facebook', 'facebook.com/nasch'),
    ).toMatch(/https/);
    expect(
      validateSettingValue('social.facebook', 'http://facebook.com/nasch'),
    ).toMatch(/https/);
    expect(
      validateSettingValue('social.x', 'https://user:pw@x.com/nasch'),
    ).toMatch(/https/);
  });

  it('takes a WhatsApp number as digits in international format', () => {
    expect(
      validateSettingValue('store.whatsappNumber', '8801700000000'),
    ).toBeNull();
    expect(
      validateSettingValue('store.whatsappNumber', '+8801700000000'),
    ).toMatch(/digits/);
    expect(validateSettingValue('store.whatsappNumber', '01700')).toMatch(
      /digits/,
    );
  });

  it('checks shop opening hours and keeps them optional (D-87)', () => {
    expect(
      validateSettingValue(
        'store.openingHours',
        'Sa-Th 10:00-21:00, Fr 15:00-21:00',
      ),
    ).toBeNull();
    expect(validateSettingValue('store.openingHours', '')).toBeNull();
    expect(validateSettingValue('store.openingHours', '10am to 9pm')).toMatch(
      /^Shop opening hours: /,
    );
    expect(validateSettingValue('store.mapUrl', 'maps.google.com')).toMatch(
      /https/,
    );
  });

  it('ignores a stored value that no longer fits', () => {
    expect(parseStored('store.whatsappNumber', '+880 1700')).toBeNull();
    expect(parseStored('social.youtube', 'https://youtube.com/@nasch')).toBe(
      'https://youtube.com/@nasch',
    );
  });
});
