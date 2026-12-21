import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateConfirmationCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `HS-${code}`;
}

export function generatePinCode(): string {
  return String(crypto.randomInt(1000, 9999));
}

export function generatePaymentReference(): string {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PAY-DEMO-${suffix}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}
