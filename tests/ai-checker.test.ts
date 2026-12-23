import { describe, expect, it } from 'vitest'
import {
  classifyAiApiResponse,
  classifyGeminiResponse,
  detectRestrictedCountry
} from '../src/main/diagnostics/ai-checker'

describe('ai-checker classifiers', () => {
  it('detects restricted country codes', () => {
    expect(detectRestrictedCountry('HK')).toBe(true)
    expect(detectRestrictedCountry('cn')).toBe(true)
    expect(detectRestrictedCountry('RU')).toBe(true)
    expect(detectRestrictedCountry('US')).toBe(false)
    expect(detectRestrictedCountry('JP')).toBe(false)
    expect(detectRestrictedCountry(undefined)).toBe(false)
  })

  it('classifies Gemini web responses accurately', () => {
    expect(classifyGeminiResponse(200, 'https://gemini.google.com/', '<html>Gemini</html>').status).toBe(
      'unlocked'
    )
    expect(
      classifyGeminiResponse(302, 'https://accounts.google.com/ServiceLogin', '').status
    ).toBe('unlocked')
    expect(
      classifyGeminiResponse(
        200,
        'https://gemini.google.com/',
        "Gemini isn't supported in your country"
      ).status
    ).toBe('blocked')
    expect(
      classifyGeminiResponse(
        200,
        'https://www.google.com/sorry/index',
        'Our systems have detected unusual traffic from your computer network'
      ).status
    ).toBe('blocked')
    expect(classifyGeminiResponse(403, 'https://gemini.google.com/', '').status).toBe('blocked')
  })

  it('classifies Gemini API responses accurately', () => {
    expect(
      classifyAiApiResponse(400, 'User location is not supported for the API use.').status
    ).toBe('blocked')
    expect(
      classifyAiApiResponse(
        403,
        'Method doesn\'t allow unregistered callers (callers without established identity). Please use API Key or other form of API consumer identity.'
      ).status
    ).toBe('unlocked')
    expect(
      classifyAiApiResponse(400, 'API key not valid. Please pass a valid API key.').status
    ).toBe('unlocked')
    expect(classifyAiApiResponse(200, '{"models":[]}').status).toBe('unlocked')
    expect(classifyAiApiResponse(500, 'Internal error').status).toBe('error')
  })
})
