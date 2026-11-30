import { z } from 'zod'

export const requiredTextSchema = z.string().trim().min(1, 'This field is required')

export type QueryFields = {
  field: string
  operator: string
  combinator: 'and' | 'or'
  value: string
  query?: QueryFields[]
}

export const querySchema: z.ZodType<QueryFields, QueryFields> = z.lazy(() =>
  z.object({
    field: requiredTextSchema,
    operator: requiredTextSchema,
    combinator: z.enum(['and', 'or']),
    value: z.string(),
    query: z.array(querySchema).optional(),
  }).superRefine((query, context) => {
    if (query.operator !== 'Present' && !query.value.trim()) {
      context.addIssue({ code: 'custom', path: ['value'], message: 'This field is required' })
    }
  }),
)

const baseFormSchema = z.object({
  flagName: requiredTextSchema,
  disable: z.boolean(),
  trackEvents: z.boolean(),
  variations: z.array(z.object({
    name: requiredTextSchema,
    value: z.boolean(),
  })),
  defaultServe: requiredTextSchema,
  metadata: z.array(z.object({
    key: requiredTextSchema,
    value: requiredTextSchema,
  })),
})

const validateDefault = (form: z.infer<typeof baseFormSchema>, context: z.RefinementCtx) => {
  if (form.defaultServe && !form.variations.some((variation) => variation.name === form.defaultServe)) {
    context.addIssue({ code: 'custom', path: ['defaultServe'], message: 'Select an existing variation' })
  }
}

export const editorFormSchema = baseFormSchema.superRefine(validateDefault)
export const featureFlagFormSchema = baseFormSchema.extend({
  targeting: z.array(z.object({
    id: z.number(),
    name: requiredTextSchema,
    query: z.array(querySchema),
  })),
}).superRefine(validateDefault)

export type RegisterForm = z.infer<typeof featureFlagFormSchema>
