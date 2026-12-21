import {
  changesAnything,
  sameAddress,
  type AddressFields,
} from './address-book';

const base: AddressFields = {
  label: 'Home',
  recipientName: 'Ayesha Rahman',
  phone: '+8801712345678',
  thanaId: 't1',
  area: 'Block C',
  line1: 'House 12, Road 5',
  landmark: 'Near the mosque',
  postalCode: '1212',
};

describe('address book rules', () => {
  it('treats case and spacing as the same address', () => {
    expect(
      sameAddress(base, {
        ...base,
        line1: '  house 12,   road 5 ',
        recipientName: 'AYESHA RAHMAN',
      }),
    ).toBe(true);
  });
  it('a different thana is a different address', () => {
    expect(sameAddress(base, { ...base, thanaId: 't2' })).toBe(false);
  });
  it('a different phone is a different address', () => {
    expect(sameAddress(base, { ...base, phone: '+8801812345678' })).toBe(false);
  });
  it('detects a landmark-only or label-only change', () => {
    expect(
      changesAnything(base, { ...base, landmark: 'Opposite the school' }),
    ).toBe(true);
    expect(changesAnything(base, { ...base, label: 'Office' })).toBe(true);
    expect(changesAnything(base, { ...base })).toBe(false);
  });
});
