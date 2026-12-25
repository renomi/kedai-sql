import { beforeEach, expect, test } from 'vitest'

import { draftActions, getDraftsSnapshot } from '../drafts'

const { bringBack, forgetDrafts, putInPlayground, typeInPlayground } = draftActions

const start = '-- a comment\nSELECT 1;'
const type = (sql: string) => typeInPlayground(sql, start)
const editor = () => getDraftsSnapshot()['playground']
const before = () => getDraftsSnapshot()['playground-before']

beforeEach(forgetDrafts)

test('what was brought back is still the reader’s own work', () => {
  type('SELECT mine;')
  putInPlayground('SELECT card;')
  bringBack()
  putInPlayground('SELECT card;')
  expect(before()).toBe('SELECT mine;')
})

test('a card that somebody has changed is their own work', () => {
  putInPlayground('SELECT card;')
  type('SELECT card, mine;')
  putInPlayground('SELECT other;')
  expect(before()).toBe('SELECT card, mine;')
  type('SELECT other, mine;')
  bringBack()
  expect([editor(), before()]).toEqual(['SELECT card, mine;', 'SELECT other, mine;'])
})

test('an empty editor and the text at the start are nothing to bring back', () => {
  putInPlayground('SELECT card;')
  expect(before()).toBeUndefined()
  type('  \n')
  putInPlayground('SELECT card;')
  expect(before()).toBeUndefined()
  type(start)
  putInPlayground('SELECT card;')
  expect(before()).toBeUndefined()
})
