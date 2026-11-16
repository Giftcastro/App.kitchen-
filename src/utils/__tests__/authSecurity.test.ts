import {
  generateStrongPassword,
  getAuthEndpointPath,
  parseAppViewFromPath,
  parseAuthRouteFromPath,
  OTP_LENGTH,
} from '../authSecurity';
import { clearRecoveryProof, isRecoveryProven, markRecoveryProven } from '../recoveryProof';

describe('generated passwords', () => {
  it('always meets every rule the sign-up form asks for', () => {
    for (let i = 0; i < 300; i++) {
      const pwd = generateStrongPassword(16);
      expect(pwd).toHaveLength(16);
      expect(pwd).toMatch(/[A-Z]/);
      expect(pwd).toMatch(/[a-z]/);
      expect(pwd).toMatch(/[0-9]/);
      expect(pwd).toMatch(/[^A-Za-z0-9]/);
    }
  });

  it('is never shorter than 12 characters, whatever is asked for', () => {
    expect(generateStrongPassword(4)).toHaveLength(12);
    expect(generateStrongPassword(0)).toHaveLength(12);
  });

  it('does not repeat', () => {
    const seen = new Set(Array.from({ length: 500 }, () => generateStrongPassword(16)));
    expect(seen.size).toBe(500);
  });

  it('uses the secure random source, not Math.random', () => {
    const insecure = jest.spyOn(Math, 'random');
    const secure = jest.spyOn(globalThis.crypto, 'getRandomValues');
    generateStrongPassword(16);
    expect(secure).toHaveBeenCalled();
    expect(insecure).not.toHaveBeenCalled();
    insecure.mockRestore();
    secure.mockRestore();
  });
});

describe('address-bar routes', () => {
  it('never opens the admin portal from the address alone', () => {
    expect(parseAppViewFromPath('/admin', false)).toBe('home');
    expect(parseAppViewFromPath('/ADMIN/', false)).toBe('home');
    expect(parseAppViewFromPath('/x/admin', false)).toBe('home');
    expect(parseAppViewFromPath('/admin', true)).toBe('admin');
  });

  it('sends unknown addresses to the default screen for the role', () => {
    expect(parseAppViewFromPath('/nonsense', false)).toBe('home');
    expect(parseAppViewFromPath('/nonsense', true)).toBe('admin');
    expect(parseAppViewFromPath('/orders', false)).toBe('orders');
  });

  it('maps each sign-in step to its own address and back', () => {
    expect(getAuthEndpointPath('sign_in', 'email')).toBe('/auth/login');
    expect(getAuthEndpointPath('sign_up', 'pin')).toBe('/auth/verify');
    expect(getAuthEndpointPath('sign_up', 'profile')).toBe('/auth/complete-profile');
    expect(parseAuthRouteFromPath('/auth/forgot-password/')).toEqual({ mode: 'forgot_password', signUpStage: 'email' });
    expect(parseAuthRouteFromPath('/anything-else')).toEqual({ mode: 'sign_in', signUpStage: 'email' });
  });

  it('expects an 8-digit email code', () => {
    expect(OTP_LENGTH).toBe(8);
  });
});

describe('proof that a password reset was confirmed', () => {
  it('starts unproven, and is cleared after use', () => {
    clearRecoveryProof();
    expect(isRecoveryProven()).toBe(false);
    markRecoveryProven();
    expect(isRecoveryProven()).toBe(true);
    clearRecoveryProof();
    expect(isRecoveryProven()).toBe(false);
  });
});
