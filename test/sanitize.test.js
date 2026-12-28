'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPortfolio, validatePortfolio, buildBlocklist, assertNoLeak, assertNoSecrets } = require('../scripts/sanitize');

const NOW = new Date('2026-01-15T00:00:00Z');

function repo(overrides) {
  return {
    name: 'public-app', fullName: 'demo/public-app', owner: 'demo', url: 'https://github.com/demo/public-app', homepage: null,
    description: 'A public app', topics: [], private: false, excluded: false, stars: 0, forks: 0,
    primary: 'Web Applications', categories: ['Web Applications'], platform: 'Web', techs: ['TypeScript'], caps: [],
    maturity: 'Active', pushedAt: '2026-01-10T00:00:00Z', commitTotal: 5, commits: ['2026-01-10'],
    ...overrides,
  };
}

const secretRepo = repo({
  name: 'zebrafish-ledger', fullName: 'demo/zebrafish-ledger', url: 'https://github.com/demo/zebrafish-ledger',
  description: 'Books for the Zebrafish client', topics: ['quokka'], private: true,
});

const analysis = { login: 'demo', mode: 'private', partial: false, windowStart: '2026-01-01T00:00:00Z', repos: [repo({}), secretRepo] };

test('a private repository is reduced to an anonymous entry', () => {
  const portfolio = buildPortfolio(analysis, NOW);
  validatePortfolio(portfolio, analysis);

  const text = JSON.stringify(portfolio).toLowerCase();
  for (const word of ['zebrafish', 'ledger', 'quokka']) assert.ok(!text.includes(word), `${word} must not appear`);
  assert.equal(portfolio.projects.filter((p) => p.kind === 'private').length, 1);
  assert.ok(text.includes('public-app'));
});

test('validation rejects a private description that slipped through', () => {
  const portfolio = buildPortfolio(analysis, NOW);
  portfolio.projects.find((p) => p.kind === 'private').title = secretRepo.description;
  assert.throws(() => validatePortfolio(portfolio, analysis), (e) => /outside the allowed vocabulary/.test(e.message) && !/zebrafish/i.test(e.message));
});

test('validation rejects an extra field on a private project', () => {
  const portfolio = buildPortfolio(analysis, NOW);
  portfolio.projects.find((p) => p.kind === 'private').stars = 3;
  assert.throws(() => validatePortfolio(portfolio, analysis), /unexpected field/);
});

test('the leak check finds names, name fragments, URLs and topics', () => {
  const blocklist = buildBlocklist(analysis);
  for (const text of ['zebrafish-ledger', 'the Zebrafish project', secretRepo.url, 'quokka']) {
    assert.throws(() => assertNoLeak(`<svg>${text}</svg>`, blocklist), /privacy check failed/);
  }
  assertNoLeak('<svg>public-app in TypeScript</svg>', blocklist);
});

test('the secret check recognises every token type used by the workflow', () => {
  const body = 'A1b2C3d4E5f6G7h8I9j0';
  for (const token of [`waka_tok_${body}`, 'waka_01234567-89ab-cdef-0123-456789abcdef', `ghp_${body}`, `gho_${body}`, `ghs_${body}`, `ghu_${body}`, `ghr_${body}`, `github_pat_${body}`]) {
    assert.throws(() => assertNoSecrets(`<text>${token}</text>`), /secret check failed/, token.slice(0, 11));
  }
  assertNoSecrets('<text>WakaTime coding activity, 12 hrs</text>');
});
