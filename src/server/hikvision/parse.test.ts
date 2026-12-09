// Run: node --test src/server/hikvision/parse.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCardInfoSearch, parseUserInfoSearch } from './parse.ts';

const page = (users: unknown, extra = {}) =>
  JSON.stringify({
    UserInfoSearch: {
      searchID: '1',
      responseStatusStrg: 'MORE',
      numOfMatches: 2,
      totalMatches: 5,
      ...(users === undefined ? {} : { UserInfo: users }),
      ...extra,
    },
  });

test('reads employeeNo, name and the validity window', () => {
  const parsed = parseUserInfoSearch(
    page([
      {
        employeeNo: 'abc',
        name: 'Ann',
        Valid: {
          enable: true,
          beginTime: '2026-01-01T00:00:00',
          endTime: '2030-01-01T00:00:00',
        },
      },
      { employeeNo: 'def', name: 'Bob' },
    ]),
  );
  assert.equal(parsed?.totalMatches, 5);
  assert.deepEqual(parsed?.users, [
    {
      employeeNo: 'abc',
      name: 'Ann',
      validFrom: '2026-01-01T00:00:00',
      validTo: '2030-01-01T00:00:00',
    },
    { employeeNo: 'def', name: 'Bob', validFrom: null, validTo: null },
  ]);
});

test('a single match arrives as a bare object, none as no UserInfo key', () => {
  assert.equal(
    parseUserInfoSearch(page({ employeeNo: 'abc', name: 'Ann' }))?.users.length,
    1,
  );
  assert.deepEqual(parseUserInfoSearch(page(undefined))?.users, []);
});

test('an entry with no string employeeNo is dropped but still counted as returned', () => {
  const parsed = parseUserInfoSearch(page([{ employeeNo: 7 }]));
  assert.deepEqual(parsed?.users, []);
  assert.equal(parsed?.returnedCount, 1);
  assert.equal(parseUserInfoSearch('not json'), null);
});

const cardPage = (cards: unknown) =>
  JSON.stringify({
    CardInfoSearch: {
      searchID: '1',
      responseStatusStrg: 'OK',
      numOfMatches: 1,
      totalMatches: 1,
      ...(cards === undefined ? {} : { CardInfo: cards }),
    },
  });

test('reads cards with employeeNo, cardNo, type and leader flag', () => {
  const parsed = parseCardInfoSearch(
    cardPage([
      { employeeNo: 'abc', cardNo: '482717', cardType: 'normalCard' },
      { employeeNo: 'def', cardNo: '9', cardType: '', leaderCard: true },
    ]),
  );
  assert.equal(parsed?.returnedCount, 2);
  assert.deepEqual(parsed?.cards, [
    {
      employeeNo: 'abc',
      cardNo: '482717',
      cardType: 'normalCard',
      leaderCard: null,
    },
    { employeeNo: 'def', cardNo: '9', cardType: null, leaderCard: 'true' },
  ]);
});

test('a single card is a bare object, none is no CardInfo key, bad entries drop', () => {
  assert.equal(
    parseCardInfoSearch(cardPage({ employeeNo: 'a', cardNo: '1' }))?.cards
      .length,
    1,
  );
  assert.deepEqual(parseCardInfoSearch(cardPage(undefined))?.cards, []);
  const dropped = parseCardInfoSearch(cardPage([{ employeeNo: 'a' }]));
  assert.deepEqual(dropped?.cards, []);
  assert.equal(dropped?.returnedCount, 1);
  assert.equal(parseCardInfoSearch('nope'), null);
});
