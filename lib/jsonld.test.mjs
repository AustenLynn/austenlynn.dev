import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateJsonLd } from './jsonld.mjs';

const person = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  '@id': 'https://example.com/#person',
  name: 'Ada',
  alternateName: 'A. L.',
  sameAs: ['https://github.com/ada'],
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'Somewhere' },
};

test('a valid object has no errors', () => {
  assert.deepEqual(validateJsonLd(person), []);
});

test('properties inherited from a parent type are allowed', () => {
  // url is declared on Thing, Person inherits it.
  assert.deepEqual(validateJsonLd({ ...person, url: 'https://example.com/' }), []);
});

test('an unknown type is reported', () => {
  const errors = validateJsonLd({ ...person, '@type': 'Persson' });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /unknown type "Persson"/);
});

test('a property the type does not have is reported, with its path', () => {
  const errors = validateJsonLd({ ...person, jobTitel: 'Engineer' });
  assert.deepEqual(errors, ['Person.jobTitel: "jobTitel" is not a property of Person']);
});

test('nested objects are checked too', () => {
  const errors = validateJsonLd({
    ...person,
    alumniOf: { '@type': 'CollegeOrUniversity', nmae: 'Somewhere' },
  });
  assert.deepEqual(errors, [
    'Person.alumniOf.nmae: "nmae" is not a property of CollegeOrUniversity',
  ]);
});

test('arrays of objects and a list of types are handled', () => {
  const page = {
    '@context': 'https://schema.org',
    '@type': ['ProfilePage', 'WebPage'],
    mainEntity: { '@id': 'https://example.com/#person' },
    hasPart: [{ '@type': 'CreativeWork', name: 'x' }, { '@type': 'Nope' }],
  };
  assert.deepEqual(validateJsonLd(page), ['ProfilePage.hasPart[1]: unknown type "Nope"']);
});

test('a missing or foreign @context is reported at the top level only', () => {
  const { '@context': _, ...noContext } = person;
  assert.deepEqual(validateJsonLd(noContext), ['Person: @context must be https://schema.org']);
});

test('enumeration members are accepted as values', () => {
  const offer = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    availability: 'https://schema.org/InStock',
  };
  assert.deepEqual(validateJsonLd(offer), []);
});
