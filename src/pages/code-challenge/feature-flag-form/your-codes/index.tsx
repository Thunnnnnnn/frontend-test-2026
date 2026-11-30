import { useId, useState, useRef } from 'react'
import type { ComponentProps } from 'react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { Input } from '#/components/ui/input'
import { DragDropProvider } from '@dnd-kit/react'
import type { DragEndEvent } from '@dnd-kit/react'
import { arrayMove } from '@dnd-kit/helpers';
import { editorFormSchema, requiredTextSchema } from '#/schemas/feature-flag-form.schema'
import { useForm } from "@tanstack/react-form";

const queryId = Symbol('queryId')
let nextQueryId = 0

const operatorOptions = [
  'Equals to',
  'Not equals to',
  'Less than',
  'Greater than',
  'Less than equal to',
  'Greater than equal to',
  'Contains',
  'Start with',
  'End with',
  'In a List',
  'Present',
  'Not',
]

const operatorTokens: Record<(typeof operatorOptions)[number], string> = {
  'Equals to': 'eq',
  'Not equals to': 'ne',
  'Less than': 'lt',
  'Greater than': 'gt',
  'Less than equal to': 'le',
  'Greater than equal to': 'ge',
  'Contains': 'co',
  'Start with': 'sw',
  'End with': 'ew',
  'In a List': 'in',
  'Present': 'pr',
  'Not': 'not',
}

type Query = {
  [queryId]: number
  field: string
  operator: string
  combinator: 'and' | 'or'
  value: string
  query?: Query[]
}

function createQuery(): Query {
  return { [queryId]: nextQueryId++, field: '', operator: 'Equals to', combinator: 'or', value: '' }
}

function formatQuery(queries: Query[]): string {
  return queries.reduce((result, item) => {
    const operator = operatorTokens[item.operator]
    let expression = ''

    if (item.field) {
      if (operator === 'pr') {
        expression = `${item.field} pr`
      } else if (operator === 'not') {
        expression = `not (${item.field} eq ${JSON.stringify(item.value)})`
      } else {
        const value = operator === 'in'
          ? `[${item.value.split(',').map((part) => JSON.stringify(part.trim())).join(', ')}]`
          : JSON.stringify(item.value)
        expression = `${item.field} ${operator} ${value}`
      }
    }

    const children = item.query ? formatQuery(item.query) : ''
    if (children) {
      expression = expression
        ? queries.length > 1
          ? `(${expression} ${item.combinator} (${children}))`
          : `${expression} ${item.combinator} (${children})`
        : `(${children})`
    }
    if (!expression) return result
    return result ? `${result} ${item.combinator} ${expression}` : expression
  }, '')
}

type TargetingItem = {
  id: number
  name: string
  query: Query[]
}

function reorderQuery(query: Query[], event: DragEndEvent): Query[] {
  const { source, target, canceled } = event.operation
  if (canceled || !source || !target || !isSortable(source)) return query

  const from = source.initialIndex
  const to = source.index
  if (from < 0 || from >= query.length || to < 0 || to >= query.length) return query

  return arrayMove(query, from, to)
}

function ValidatedInput({ value, onChange, onBlur, required = true, ...props }: {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  required?: boolean
} & Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur' | 'required'>) {
  const [touched, setTouched] = useState(false)
  const result = requiredTextSchema.safeParse(value)
  const error = required && touched && !result.success ? result.error.issues[0]?.message : undefined

  return (
    <div className="h-[74px]">
      <Input
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          setTouched(true)
          onBlur?.()
        }}
        aria-invalid={Boolean(error)}
        placeholder={props.placeholder}
      />
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  )
}

function Sortable({ index, query, onChange, isChild = false }: { index: number; query: Query[]; onChange: (query: Query[]) => void; isChild?: boolean }) {
  const inputId = useId()
  const [element, setElement] = useState<Element | null>(null);
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const { isDragging } = useSortable({ id: query[index][queryId], index, element, handle: handleRef });
  const children = query[index].query

  return (
    <li ref={setElement} className={isChild ? "item card p-2 border border-green-500 mt-3" : "item mb-3"} data-shadow={isDragging || undefined}>
      {isChild && <>Child {index + 1}</>}
      <div className="mb-2 flex gap-3">
        <div className="mb-2">
          <div className="flex gap-3">
            <select
              aria-label="Rule conjunction"
              value={query[index].combinator}
              onChange={(e) => {
                const combinator = e.target.value === 'and' ? 'and' : 'or'
                onChange(query.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, combinator } : item
                ))
              }}
              className="rounded-[4px] border border-border h-8 w-[100px]"
            >
              <option value="or">OR</option>
              <option value="and">AND</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          className="bg-gray-500 h-8 w-14 rounded-[4px] text-sm flex items-center justify-center text-white hover:bg-gray-600"
          onClick={() => {
            const newQuery = createQuery()
            onChange([...query, newQuery])
          }}>
          +Rule
        </button>
        <button
          type="button"
          className="bg-gray-500 h-8 w-14 rounded-[4px] text-sm flex items-center justify-center text-white hover:bg-gray-600"
          onClick={() => {
            const newQuery = createQuery()
            onChange(query.map((item, itemIndex) => itemIndex === index ? {
              ...item,
              query: [...(item.query ?? []), newQuery],
            } : item))
          }}>
          +Group
        </button>
      </div>
      <div className="flex gap-2 items-center">
        <button type="button" ref={handleRef} className="handle flex gap-3 mb-6">
          <span data-testid="drag-handle" className="queryBuilder-dragHandle" title="Drag handle">⁞⁞</span>
        </button>
        <div className="flex flex-col w-[30%]">
          <label htmlFor={`${inputId}-field`} className="text-sm">Field</label>
          <ValidatedInput id={`${inputId}-field`} value={query[index].field} onChange={(value) => {
            onChange(query.map((item, itemIndex) => itemIndex === index ? { ...item, field: value } : item));
          }} className="rounded-[4px]" placeholder="field" />
        </div>
        <div className="flex flex-col w-[30%] h-[94px]">
          <label className="text-sm">Operator</label>
          <select
            value={query[index].operator}
            onChange={(e) => {
              const newQuery = [...query];
              newQuery[index].operator = e.target.value;
              onChange(newQuery);
            }}
            className="rounded-[4px] border border-border h-8"
          >
            {operatorOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col w-[30%]">
          <label htmlFor={`${inputId}-value`} className="text-sm">Value</label>
          <ValidatedInput id={`${inputId}-value`} value={query[index].value} required={query[index].operator !== 'Present'} onChange={(value) => {
            onChange(query.map((item, itemIndex) => itemIndex === index ? { ...item, value } : item));
          }} className="rounded-[4px]" placeholder="value" />
        </div>
        <button type="button" className="rounded-full bg-red-600 h-8 w-8 flex items-center justify-center text-white hover:bg-red-700 mb-6" onClick={() => {
          onChange(query.filter((_, queryIndex) => queryIndex !== index));
        }}>
          -
        </button>
      </div>

      {children && children.length > 0 && (
        <DragDropProvider onDragEnd={(event) => {
          onChange(query.map((item, itemIndex) =>
            itemIndex === index ? { ...item, query: reorderQuery(children, event) } : item
          ));
        }}>
          <ul className="list ml-6">
            {children.map((_, childIndex) => (
              <Sortable key={children[childIndex][queryId]} index={childIndex} query={children} isChild onChange={(newQuery) => {
                onChange(query.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, query: newQuery } : item
                ));
              }} />
            ))}
          </ul>
        </DragDropProvider>
      )}
    </li >
  );
}

function YourCode() {
  const [items, setItems] = useState<TargetingItem[]>(() => [
    { id: 1, name: 'shrek', query: [createQuery()] },
  ])
  const nextTargetingId = useRef(2)
  const form = useForm({
    defaultValues: {
      flagName: "",
      disable: false,
      trackEvents: false,
      variations: [{ name: '', value: false }],
      defaultServe: "",
      metadata: [] as { key: string, value: string }[],
    },

    validators: {
      onChange: editorFormSchema,
    },


  });

  const getJsonPreview = ({ flagName, disable, trackEvents, variations, defaultServe, metadata }: typeof form.state.values) => JSON.stringify({
    flags: {
      [flagName]: {
        variations: Object.fromEntries(variations.map(({ name, value }) => [name, value])),
        disable,
        trackEvents,
        targeting: items.map(({ name, query }) => ({ name, query: formatQuery(query) })),
        defaultRule: { variation: defaultServe },
        metadata: Object.fromEntries(metadata.map(({ key, value }) => [key, value])),
      }
    }
  }, null, 2)

  return (
    <section>
      {/* <Header
        title="Create Your Code Here"
        subTitle="คุณสามารถเขียนโค้ดของคุณได้ที่นี่และลบโค๊ดตัวอย่างทิ้งได้เลย"
      /> */}
      <form onSubmit={(event) => event.preventDefault()}>
        <form.Subscribe selector={(state) => state.values}>
          {(values) => {
            const { flagName, disable, trackEvents: trackEvent, defaultServe: serve, metadata } = values
            return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-card p-5 rounded-xl border border-border shadow-sm">
            <div className="flex gap-3 items-center">
              <form.Field name="flagName">
                {(field) => (
                  <div style={{ height: '74px' }}>
                    <div className="flex flex-col">
                      <label className="text-sm">Flag Name</label>
                      <Input
                        placeholder="Flag Name"
                        className="rounded-[4px]"
                        value={flagName}
                        onChange={(e) => {
                          field.handleChange(e.target.value)
                        }}
                        onBlur={() => {
                          field.handleBlur()
                          field.validate('change')
                        }}
                        aria-invalid={!field.state.meta.isValid}
                      />
                      {!field.state.meta.isValid && (
                        <p className="text-red-500 text-sm">
                          {field.state.meta.errors
                            .map((error) => error?.message)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </form.Field>

              <div className="flex flex-row gap-3">
                <label className="text-sm mb-1">Disable</label>
                <button
                  type="button"
                  role="switch"
                  aria-label="Enable feature flag"
                  aria-checked={!disable}
                  onClick={() => form.setFieldValue('disable', (current) => !current)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${disable ? 'bg-blue-600' : 'bg-red-600'} mb-1`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white transition-transform ${disable ? 'translate-x-6' : 'translate-x-1'}`}
                  />
                </button>
              </div>
              <div className="flex flex-row gap-3">
                <label className="text-sm mb-1">Track Event</label>
                <button
                  type="button"
                  role="switch"
                  aria-label="Enable feature flag"
                  aria-checked={!trackEvent}
                  onClick={() => form.setFieldValue('trackEvents', (current) => !current)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${trackEvent ? 'bg-blue-600' : 'bg-red-600'} mb-1`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white transition-transform ${trackEvent ? 'translate-x-6' : 'translate-x-1'}`}
                  />
                </button>
              </div>
            </div>

            <div className="mt-4 text-2xl font-bold">
              Variations
            </div>

            <form.Field name="variations" mode="array">
              {(field) => (
                <>
                  {field.state.value.map((_, index) => (
                    <div key={index} className="flex gap-3 items-center mt-3">
                      <form.Field name={`variations[${index}].name`}>
                        {(subField) => (
                          <div className="flex flex-col min-h-[74px]">
                            <label className="text-sm" htmlFor={`variation-name-${index}`}>Name</label>
                            <Input
                              id={`variation-name-${index}`}
                              placeholder="variation name"
                              className="rounded-[4px]"
                              value={subField.state.value}
                              onChange={(e) => subField.handleChange(e.target.value)}
                              onBlur={() => {
                                subField.handleBlur()
                                subField.validate('change')
                              }}
                              aria-invalid={!subField.state.meta.isValid}
                            />
                            {subField.state.meta.errors.length > 0 && (
                              <p className="text-red-500 text-sm">
                                {subField.state.meta.errors.map((error) => error?.message).join(", ")}
                              </p>
                            )}
                          </div>
                        )}
                      </form.Field>
                      <form.Field name={`variations[${index}].value`}>
                        {(valueField) => (
                          <button
                            type="button"
                            role="switch"
                            aria-label="Enable variation"
                            aria-checked={valueField.state.value}
                            onClick={() => valueField.handleChange(!valueField.state.value)}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${valueField.state.value ? 'bg-blue-600' : 'bg-red-600'}`}
                          >
                            <span
                              className={`block h-4 w-4 rounded-full bg-white transition-transform ${valueField.state.value ? 'translate-x-6' : 'translate-x-1'}`}
                            />
                          </button>
                        )}
                      </form.Field>
                      <button type="button" className="rounded-full bg-red-600 h-7 w-7 flex items-center justify-center text-white hover:bg-red-700" onClick={() => field.removeValue(index)}>
                        -
                      </button>
                    </div>
                  ))}
                  <button type="button" className="rounded-full bg-blue-600 h-7 w-7 flex items-center justify-center text-white mt-3 hover:bg-blue-700" onClick={() => field.pushValue({ name: '', value: false })}>
                    +
                  </button>
                </>
              )}
            </form.Field>

            <div className="mt-4 text-2xl font-bold">
              Target specific users
            </div>
            {
              items.map((item, index) => (
                <div key={item.id} className="flex gap-2 items-center">
                  <div className="card flex items-center gap-2 mb-2 border border-green-300 my-2 p-2 w-[90%]">

                    <div className="flex flex-col">
                          <div className="mb-2">
                            <label className="text-sm">Rule Name</label>
                            <ValidatedInput
                              placeholder="Write your code here..."
                              className="rounded-[4px] min-w-[100%]"
                              value={item.name}
                              onChange={(name) => setItems((current) =>
                                current.map((entry, entryIndex) => entryIndex === index ? { ...entry, name } : entry)
                              )}
                            />
                          </div>
                      {items[index].query.length === 0 && (
                        <button
                          type="button"
                          className="bg-gray-500 h-8 w-14 rounded-[4px] text-sm flex items-center justify-center text-white hover:bg-gray-600"
                          onClick={() => {
                            const newQuery = createQuery()
                            setItems((current) => current.map((entry, entryIndex) =>
                              entryIndex === index ? { ...entry, query: [...entry.query, newQuery] } : entry
                            ))
                          }}
                        >
                          +Rule
                        </button>
                      )}
                      <DragDropProvider
                        onDragEnd={(event) => {
                          setItems((current) => current.map((entry, entryIndex) =>
                            entryIndex === index ? { ...entry, query: reorderQuery(entry.query, event) } : entry
                          ));
                        }}
                      >
                        <ul className="list">
                          {items[index].query.map((_, i) => (
                            <Sortable key={items[index].query[i][queryId]} index={i} query={items[index].query} onChange={(updatedItem) => {
                              setItems((current) =>
                                current.map((entry, entryIndex) => entryIndex === index ? { ...entry, query: updatedItem } : entry)
                              )
                            }} />
                          ))}
                        </ul>
                      </DragDropProvider>

                    </div>

                  </div>
                  <button type="button" className="rounded-full bg-red-600 h-7 w-7 flex items-center justify-center text-white hover:bg-red-700" onClick={() => {
                    setItems(items.filter((_, i) => i !== index))
                  }}>
                    -
                  </button>
                </div>
              ))
            }

            <button type="button" className="rounded-full bg-blue-600 h-7 w-7 flex items-center justify-center text-white mt-3 hover:bg-blue-700" onClick={() => {
              setItems([...items, { name: '', id: nextTargetingId.current++, query: [] }])
            }}>
              +
            </button>
            <div className="mt-4 text-2xl font-bold">
              Default
            </div>

            <div className="card flex items-center gap-2 mb-2 border border-green-300 my-2 p-2 w-[90%]">
              <label>serve</label>
              <form.Field name="defaultServe">
                {(field) => (
                  <div className="flex flex-col">
                    <select
                      aria-label="Default variation"
                      aria-invalid={!field.state.meta.isValid}
                      value={serve}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={() => {
                        field.handleBlur()
                        field.validate('change')
                      }}
                      className="rounded-[4px] border border-border h-8 w-[200px]"
                    >
                      <option value="">Select a variation</option>
                      {serve && !values.variations.some((option) => option.name === serve) && (
                        <option value={serve}>{serve} (no longer available)</option>
                      )}
                      {values.variations.filter((option) => option.name).map((option, index) => (
                        <option key={index} value={option.name}>{option.name}</option>
                      ))}
                    </select>
                    {field.state.meta.errors.length > 0 && (
                      <p className="text-red-500 text-sm">{field.state.meta.errors.map((error) => error?.message).join(', ')}</p>
                    )}
                  </div>
                )}
              </form.Field>
            </div>
            <div className="mt-4 text-2xl font-bold">
              Metadata
            </div>

            <form.Field name="metadata" mode="array">
              {(field) => (
                <>
                {metadata.length !== 0 ?
                metadata.map((_, index) => (
                  <div key={index} className="card flex items-center gap-2 mb-2 my-2 p-2 w-[90%]">
                    <form.Field name={`metadata[${index}].key`}>
                      {(subField) => (
                        <div className="flex flex-col">
                          <Input aria-label="Metadata key" placeholder="Key" value={subField.state.value} onChange={(e) => subField.handleChange(e.target.value)} onBlur={() => { subField.handleBlur(); subField.validate('change') }} aria-invalid={!subField.state.meta.isValid} className="rounded-[4px] border border-border h-8 w-[100px]" />
                          {subField.state.meta.errors.length > 0 && <p className="text-red-500 text-sm">{subField.state.meta.errors.map((error) => error?.message).join(', ')}</p>}
                        </div>
                      )}
                    </form.Field>
                    <form.Field name={`metadata[${index}].value`}>
                      {(subField) => (
                        <div className="flex flex-col">
                          <Input aria-label="Metadata value" placeholder="Value" value={subField.state.value} onChange={(e) => subField.handleChange(e.target.value)} onBlur={() => { subField.handleBlur(); subField.validate('change') }} aria-invalid={!subField.state.meta.isValid} className="rounded-[4px] border border-border h-8 w-[100px]" />
                          {subField.state.meta.errors.length > 0 && <p className="text-red-500 text-sm">{subField.state.meta.errors.map((error) => error?.message).join(', ')}</p>}
                        </div>
                      )}
                    </form.Field>
                    <button type="button" className="rounded-full bg-red-600 h-7 w-7 flex items-center justify-center text-white hover:bg-red-700" onClick={() => field.removeValue(index)}>
                      -
                    </button>
                  </div>
                )) : <span>Add new metadata to your flag</span>}
                <button type="button" className="rounded-full bg-blue-600 h-7 w-7 flex items-center justify-center text-white mt-3 hover:bg-blue-700" onClick={() => field.pushValue({ key: '', value: '' })}>
                  +
                </button>
                </>
              )}
            </form.Field>

          </div>
          <section className="space-y-5">
            <div className="bg-slate-950 rounded-xl border border-border overflow-hidden">
              <div className="bg-slate-900 px-4 py-2 border-b border-border flex justify-between items-center">
                <span className="text-xs font-mono text-slate-400">
                  expected.json
                </span>
                <div className="flex gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-yellow-500"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                </div>
              </div>
              <div className="p-6 font-mono text-sm leading-relaxed">
                <pre className="text-blue-300">
                  {getJsonPreview(values)}
                </pre>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 italic text-sm">
              <strong>Tip:</strong> อย่าลืมใช้ <code>form.Subscribe</code>{' '}
              ในการดึงค่าจาก TanStack Form ไปแสดงผลในหน้าต่าง Preview ด้านบนแบบ
              Real-time!
            </div>
          </section>
        </div>
            )
          }}
        </form.Subscribe>
      </form>

    </section >
  )
}

export default YourCode
