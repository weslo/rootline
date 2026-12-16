import { describe, expect, it } from 'vitest';
import { wikipediaLink } from '../src/viewer/lib/wiki';

describe('wikipediaLink', () => {
  it('turns a title into an English article link', () => {
    expect(wikipediaLink({ wikipedia: 'Ada Lovelace' })).toEqual({
      url: 'https://en.wikipedia.org/wiki/Ada_Lovelace',
      title: 'Ada Lovelace',
    });
  });
  it('takes a language prefix', () => {
    expect(wikipediaLink({ wikipedia: 'fr:Guillaume le Conquérant' })?.url).toBe('https://fr.wikipedia.org/wiki/Guillaume_le_Conqu%C3%A9rant');
  });
  it('keeps a full Wikipedia link and names its article', () => {
    expect(wikipediaLink({ wikipedia: 'https://en.wikipedia.org/wiki/William_the_Conqueror' })).toEqual({
      url: 'https://en.wikipedia.org/wiki/William_the_Conqueror',
      title: 'William the Conqueror',
    });
  });
  it('links nowhere but Wikipedia', () => {
    expect(wikipediaLink({ wikipedia: 'https://example.com/wiki/X' })).toBeUndefined();
    expect(wikipediaLink({ wikipedia: 'http://en.wikipedia.org/wiki/X' })).toBeUndefined();
    // anything that isn't a link is a title, and stays on Wikipedia
    expect(wikipediaLink({ wikipedia: 'javascript:alert(1)' })?.url).toBe('https://en.wikipedia.org/wiki/javascript%3Aalert(1)');
    expect(wikipediaLink({ wikipedia: 'https://en.wikipedia.org.evil.test/wiki/X' })).toBeUndefined();
    expect(wikipediaLink({})).toBeUndefined();
    expect(wikipediaLink(undefined)).toBeUndefined();
  });
});
