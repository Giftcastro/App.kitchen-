import { isValidFullName, isValidPhoneNumber } from '../profileFields';

describe('isValidFullName', () => {
  it.each(['Thandi Mokoena', "  Jan-Pieter O'Neill  ", 'Zoë Ndlovu'])('accepts %p', (name) => {
    expect(isValidFullName(name)).toBe(true);
  });

  it.each(['', 'Al', 'A'.repeat(121), 'Bad\nName', 'Tab\tName'])('refuses %p', (name) => {
    expect(isValidFullName(name)).toBe(false);
  });
});

describe('isValidPhoneNumber', () => {
  it.each(['082 123 4567', '+27 (82) 123-4567', '011.555.0192', '123456789012345'])('accepts %p', (phone) => {
    expect(isValidPhoneNumber(phone)).toBe(true);
  });

  it.each(['0821234', '1234567890123456', '<script>alert(1)</script>', '082 123 4567 ext 2', ''])(
    'refuses %p',
    (phone) => {
      expect(isValidPhoneNumber(phone)).toBe(false);
    }
  );
});
