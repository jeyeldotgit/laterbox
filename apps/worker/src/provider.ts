export interface MediaResult {
  text: string
  confidence?: number | null
}

export interface SuggestionChoice {
  kind: 'tag' | 'collection'
  value: string
  label: string
}

export interface SuggestionInput {
  text: string
  choices: SuggestionChoice[]
}

export interface WorkerProvider {
  embed(texts: string[], signal: AbortSignal): Promise<number[][]>
  ocr(blob: Blob, signal: AbortSignal): Promise<MediaResult>
  transcribe(blob: Blob, signal: AbortSignal): Promise<MediaResult>
  suggest(input: SuggestionInput, signal: AbortSignal): Promise<SuggestionChoice[]>
}
