import { describe, expect, it } from 'vitest';
import { lienWhatsapp, numeroWhatsapp } from './whatsapp';

describe('numeroWhatsapp', () => {
  it('convertit un mobile malgache local', () => {
    expect(numeroWhatsapp('034 12 345 67')).toBe('261341234567');
    expect(numeroWhatsapp('032-12-345-67')).toBe('261321234567');
    expect(numeroWhatsapp('34 12 345 67')).toBe('261341234567');
  });
  it('garde un numéro international', () => {
    expect(numeroWhatsapp('+261 34 12 345 67')).toBe('261341234567');
    expect(numeroWhatsapp('00261341234567')).toBe('261341234567');
    expect(numeroWhatsapp('+33 6 12 34 56 78')).toBe('33612345678');
    expect(numeroWhatsapp('261341234567')).toBe('261341234567');
  });
  it('refuse un numéro vide ou trop court', () => {
    expect(numeroWhatsapp('')).toBeNull();
    expect(numeroWhatsapp(null)).toBeNull();
    expect(numeroWhatsapp('12 34')).toBeNull();
    expect(numeroWhatsapp('pas de numéro')).toBeNull();
  });
});

describe('lienWhatsapp', () => {
  it('encode le texte', () => {
    expect(lienWhatsapp('261341234567', 'Bonjour, voici')).toBe('https://wa.me/261341234567?text=Bonjour%2C%20voici');
    expect(lienWhatsapp('261341234567')).toBe('https://wa.me/261341234567');
  });
});
