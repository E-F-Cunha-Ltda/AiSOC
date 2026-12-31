import { describe, expect, it } from 'vitest';

import { LOCALES, localeCoverage, negotiateLocale, translate } from './index';

describe('Sentinel brand and CloudPilot locale', () => {
  it('uses Sentinel in English and Sentinela in Portuguese', () => {
    expect(translate('en', 'brand.name')).toBe('Sentinel');
    expect(translate('pt', 'brand.name')).toBe('Sentinela');
  });

  it('maps the CloudPilot Portuguese locale to the console catalogue', () => {
    expect(negotiateLocale(['pt-BR'])).toBe('pt');
    expect(negotiateLocale(['en-US'])).toBe('en');
  });

  it('ships a complete Portuguese catalogue for the embedded console', () => {
    const { total, translated } = localeCoverage('pt');
    expect(total).toBeGreaterThan(0);
    expect(translated).toBe(total);
  });

  it('keeps Portuguese left-to-right', () => {
    expect(LOCALES.pt.dir).toBe('ltr');
  });
});
