import { describe, expect, it } from 'vitest'
import { featureFlagFormSchema } from './feature-flag-form.schema'

const validFlag = {
  flagName: 'flag',
  disable: false,
  trackEvents: false,
  variations: [{ name: 'on', value: true }],
  targeting: [{
    id: 1,
    name: 'rule',
    query: [{
      field: 'name',
      operator: 'Equals to',
      combinator: 'and' as const,
      value: 'test',
      query: [{ field: 'active', operator: 'Present', combinator: 'or' as const, value: '' }],
    }],
  }],
  defaultServe: 'on',
  metadata: [{ key: 'team', value: 'web' }],
}

describe('featureFlagFormSchema', () => {
  it('accepts nested rules, including Present without a value', () => {
    expect(featureFlagFormSchema.safeParse(validFlag).success).toBe(true)
  })

  it('reports errors on the relevant nested fields', () => {
    const result = featureFlagFormSchema.safeParse({
      ...validFlag,
      targeting: [{
        ...validFlag.targeting[0],
        name: '',
        query: [{
          ...validFlag.targeting[0].query[0],
          field: ' ',
          value: '',
          query: [{ field: '', operator: 'Equals to', combinator: 'or', value: '' }],
        }],
      }],
      metadata: [{ key: '', value: '' }],
      defaultServe: 'missing',
    })
    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected validation errors')
    const paths = result.error.issues.map((issue) => issue.path.join('.'))
    expect(paths).toEqual(expect.arrayContaining([
      'targeting.0.name',
      'targeting.0.query.0.field',
      'targeting.0.query.0.value',
      'targeting.0.query.0.query.0.field',
      'targeting.0.query.0.query.0.value',
      'metadata.0.key',
      'metadata.0.value',
      'defaultServe',
    ]))
  })
})
