/**
 * Whether this app session really came from a password-reset email or code.
 * The address bar alone proves nothing: anyone can type /auth/reset-password.
 * Only the auth server confirming a recovery link or code sets this.
 */
let proven = false;

export const markRecoveryProven = (): void => {
  proven = true;
};

export const clearRecoveryProof = (): void => {
  proven = false;
};

export const isRecoveryProven = (): boolean => proven;
