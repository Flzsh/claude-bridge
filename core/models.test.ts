import { describe, expect, test } from 'claude-code/testing'
import { modelName } from './jobs'
import { choiceName, codexChoices, fromTyped, newest, parseModels } from './models'

const one = (name: string, version: string, family: string) => ({ name, version, family, efforts: ['low', 'high'] })
const text = JSON.stringify({
  v: 1,
  codex: {
    main: { at: 200, models: [one('gpt-6.2-sol', '6.2', 'sol'), one('gpt-6.10-sol', '6.10', 'sol'), one('gpt-6-astra', '6', 'astra')] },
    work: { at: 100, models: [one('gpt-6.3-astra', '6.3', 'astra'), one('gpt-6.2-sol', '6.2', 'sol'), one('gpt-6.1-terra', '6.1', 'terra')] },
  },
  gemini: { at: 300, models: [{ name: 'gemini-helium', version: '', family: 'helium', efforts: [] }] },
})

describe('models', () => {
  test('reads the lists and how old the oldest is', () => {
    const models = parseModels(text)
    expect(models.codex.main?.length).toBe(3)
    expect(models.gemini[0]?.name).toBe('gemini-helium')
    expect(models.at).toBe(100)
    expect(parseModels('{')).toEqual({ codex: {}, gemini: [], at: 0 })
    expect(parseModels(null).at).toBe(0)
  })
  test('a name that is no name is left out', () => {
    expect(parseModels(JSON.stringify({ codex: { main: { at: 1, models: [{ name: '$(rm)' }, null, { name: 'gpt-7' }] } } })).codex.main).toEqual([{ name: 'gpt-7', version: '', family: '', efforts: [] }])
  })
  test('6.10 is newer than 6.2', () => {
    expect(newest(parseModels(text).codex.main ?? [], 'sol')?.name).toBe('gpt-6.10-sol')
    expect(newest([], 'sol')).toBe(null)
  })
  test('the families come first, then the exact names of the account', () => {
    expect(codexChoices(parseModels(text), 'main')).toEqual(['sol', 'astra', 'gpt-6.2-sol', 'gpt-6.10-sol', 'gpt-6-astra'])
    expect(codexChoices(parseModels(text), 'work').slice(0, 3)).toEqual(['sol', 'astra', 'terra'])
    // Claude picks the account per job: everything counts; nothing read yet: the two families
    expect(codexChoices(parseModels(text), null)).toContain('gpt-6.3-astra')
    expect(codexChoices(parseModels(null), 'main')).toEqual(['sol', 'astra'])
    expect(codexChoices(parseModels(null), 'main', 'gpt-9-x')).toEqual(['sol', 'astra', 'gpt-9-x'])
  })
  test('how a choice reads', () => {
    expect(choiceName(parseModels(text), 'main', 'astra')).toBe('Newest Astra (6)')
    expect(choiceName(parseModels(text), null, 'astra')).toBe('Newest Astra (6.3)')
    expect(choiceName(parseModels(null), null, 'astra')).toBe('Newest Astra')
    expect(choiceName(parseModels(text), 'main', 'gpt-6.2-sol')).toBe('Sol 6.2')
    expect(modelName('gemini-helium')).toBe('Gemini Helium')
    expect(modelName('gemini-4-neon')).toBe('Gemini 4 Neon')
    expect(modelName('gemini')).toBe('Gemini')
  })
  test('a hand-typed name becomes its family', () => {
    expect(fromTyped('gpt-6.2-astra')).toBe('astra')
    expect(fromTyped('gpt-6.3-astra')).toBe('gpt-6.3-astra')
  })
})
