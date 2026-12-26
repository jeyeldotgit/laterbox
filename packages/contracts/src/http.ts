import { z } from 'zod'
import { embeddingVectorSchema, saveRefSchema } from './values.js'

export const previewRequestSchema = z.object({ url: z.string().max(10_000) })
export type PreviewRequest = z.infer<typeof previewRequestSchema>

export const previewResponseSchema = z.object({
  title: z.string().max(240),
  description: z.string().max(500),
  image: z.string().optional(),
})
export type PreviewResponse = z.infer<typeof previewResponseSchema>

export const previewFailureSchema = z.strictObject({})

const nonblankQuerySchema = z.string().max(512).refine(value => value.trim().length > 0)

// Search and Ask validate scope before consent checks and route-specific parsing.
export const queryScopeSchema = z.looseObject({
  owner: z.string(),
  consentVersion: z.number().refine(Number.isSafeInteger),
})
export type QueryScope = z.infer<typeof queryScopeSchema>

export const searchRequestSchema = queryScopeSchema.extend({
  query: nonblankQuerySchema,
  view: z.enum(['box', 'favorites', 'collection']),
  filter: z.enum(['All', 'link', 'note', 'image', 'voice', 'pdf', 'checklist', 'Read', 'Unread']),
  // The handler checks presence for collection. Supabase validates the RPC UUID.
  collectionId: z.unknown().optional(),
}).refine(request => request.view !== 'collection' || Boolean(request.collectionId), {
  path: ['collectionId'],
})
export type SearchRequest = z.infer<typeof searchRequestSchema>

export const askRequestSchema = queryScopeSchema.extend({ question: nonblankQuerySchema })
export type AskRequest = z.infer<typeof askRequestSchema>

export const hitSchema = z.object({
  ref: saveRefSchema,
  title: z.string(),
  excerpt: z.string(),
  score: z.number(),
})
export type Hit = z.infer<typeof hitSchema>

export const searchResponseSchema = z.object({ hits: z.array(hitSchema) })
export type SearchResponse = z.infer<typeof searchResponseSchema>

const claimSchema = z.object({
  text: z.string(),
  citations: z.array(hitSchema).min(1).max(3),
})

export const answerSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('missing'), claims: z.tuple([]) }),
  z.object({ status: z.literal('supported'), claims: z.array(claimSchema).min(1).max(3) }),
  z.object({ status: z.literal('conflicting'), claims: z.tuple([claimSchema, claimSchema]) }),
])
export type Answer = z.infer<typeof answerSchema>

export const askResponseSchema = z.object({ answer: answerSchema.nullable() })
export type AskResponse = z.infer<typeof askResponseSchema>

export const embedRequestSchema = z.object({ query: nonblankQuerySchema })
export type EmbedRequest = z.infer<typeof embedRequestSchema>

const queryVectorSchema = embeddingVectorSchema.refine(vector => vector.some(value => value !== 0))

// The API validates successful query vectors. Failed worker requests have no JSON body.
export const embedResponseSchema = z.array(queryVectorSchema).length(1)
export type EmbedResponse = z.infer<typeof embedResponseSchema>
