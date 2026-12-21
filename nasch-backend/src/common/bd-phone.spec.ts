import { localBdPhone, normaliseBdPhone } from './bd-phone';

describe('normaliseBdPhone', () => {
  it.each([
    ['01712345678', '+8801712345678'],
    ['01712-345678', '+8801712345678'],
    ['+8801712345678', '+8801712345678'],
    ['8801712345678', '+8801712345678'],
    ['1712345678', '+8801712345678'],
    [' 017 1234 5678 ', '+8801712345678'],
    ['01912345678', '+8801912345678'],
  ])('accepts %s', (input, expected) => {
    expect(normaliseBdPhone(input)).toBe(expected);
  });

  it.each([
    '',
    '0171234567',
    '017123456789',
    '01212345678',
    '+441712345678',
    'abc',
    null,
    12345678901,
  ])('refuses %s', (input) => {
    expect(normaliseBdPhone(input)).toBeNull();
  });

  it('formats for display', () => {
    expect(localBdPhone('+8801712345678')).toBe('01712345678');
  });
});
