import { getGlossaryEntries } from './glossary.data';

describe('getGlossaryEntries', () => {
  it('returns matching 17 entries across Spanish and English catalogs', () => {
    const esEntries = getGlossaryEntries('es');
    const enEntries = getGlossaryEntries('en');

    expect(esEntries.length).toBe(17);
    expect(enEntries.length).toBe(esEntries.length);

    expect(enEntries.map((e) => e.id)).toEqual(esEntries.map((e) => e.id));
    expect(enEntries.map((e) => e.category)).toEqual(esEntries.map((e) => e.category));
    expect(enEntries.map((e) => e.severity)).toEqual(esEntries.map((e) => e.severity));
  });

  it('translates titles, badges, and descriptions to English when lang is en', () => {
    const enEntries = getGlossaryEntries('en');
    const ec2 = enEntries.find((e) => e.id === 'leak-ec2');
    const mad = enEntries.find((e) => e.id === 'concept-mad');

    expect(ec2?.title).toContain('Idle Instances');
    expect(mad?.badge).toBe('Robust Statistics');
    expect(mad?.title).toContain('Median + MAD');
  });
});
