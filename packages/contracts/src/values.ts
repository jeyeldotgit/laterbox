import { z } from 'zod'

export const uuidSchema = z.string().regex(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)

const bookmarkIdSchema = z.string().refine(id =>
  /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9_223_372_036_854_775_807n,
)

export const saveRefSchema = z.discriminatedUnion('table', [
  z.object({ table: z.literal('bookmarks'), id: bookmarkIdSchema, revision: uuidSchema }),
  z.object({ table: z.literal('items'), id: uuidSchema, revision: uuidSchema }),
])
export type SaveRef = z.infer<typeof saveRefSchema>

export const embeddingVectorSchema = z.array(z.number()).length(384)
