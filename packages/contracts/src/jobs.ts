import { z } from 'zod'
import { embeddingVectorSchema, saveRefSchema, uuidSchema } from './values.js'

export const jobOperationSchema = z.enum(['ocr', 'transcribe', 'embed', 'suggest'])
export type JobOperation = z.infer<typeof jobOperationSchema>

export const claimJobRequestSchema = z.object({ operations: z.array(jobOperationSchema) })
export type ClaimJobRequest = z.infer<typeof claimJobRequestSchema>

export const leasedJobSchema = z.object({
  id: uuidSchema,
  owner: uuidSchema,
  lease: uuidSchema,
  operation: jobOperationSchema,
  state: z.literal('running'),
  ref: saveRefSchema,
})
export type LeasedJob = z.infer<typeof leasedJobSchema>

export const claimJobResponseSchema = leasedJobSchema.nullable()

export const jobLeaseSchema = z.object({ job_id: uuidSchema, token: uuidSchema })
export type JobLease = z.infer<typeof jobLeaseSchema>

export const finishAiJobRequestSchema = z.discriminatedUnion('outcome', [
  jobLeaseSchema.extend({ outcome: z.literal('succeeded'), result_text: z.string() }),
  jobLeaseSchema.extend({ outcome: z.enum(['failed', 'retry']), result_text: z.null() }),
])
export type FinishAiJobRequest = z.infer<typeof finishAiJobRequestSchema>

const passageSchema = z.object({
  excerpt: z.string().refine(excerpt => {
    const length = Array.from(excerpt).length
    return length >= 1 && length <= 480
  }),
  embedding: embeddingVectorSchema,
})

export const finishEmbedJobRequestSchema = jobLeaseSchema.extend({
  passages: z.array(passageSchema).max(64),
})
export type FinishEmbedJobRequest = z.infer<typeof finishEmbedJobRequestSchema>

export const finishAiSuggestionsRequestSchema = jobLeaseSchema.extend({
  choices: z.array(z.object({
    kind: z.enum(['tag', 'collection']),
    value: z.string(),
    label: z.string(),
  })),
})
export type FinishAiSuggestionsRequest = z.infer<typeof finishAiSuggestionsRequestSchema>
