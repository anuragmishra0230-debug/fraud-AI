import { createClient } from 'npm:@insforge/sdk'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
}

const transactionTypes = new Set([
  'Online payment',
  'Card payment',
  'Bank transfer',
  'Wire transfer',
  'International transfer',
  'Cash withdrawal',
])

type AnalysisRequest = {
  transaction_id?: unknown
  transaction_amount?: unknown
  transaction_type?: unknown
  sender?: unknown
  receiver?: unknown
  transaction_timestamp?: unknown
  transaction_location?: unknown
}

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new Error(`${field} is required`)
  const text = value.trim()
  if (!text || text.length > maxLength) throw new Error(`${field} must be between 1 and ${maxLength} characters`)
  return text
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (request.method !== 'POST') return respond(405, { error: 'Method not allowed' })
  const authorization = request.headers.get('Authorization')
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!accessToken) return respond(401, { error: 'Sign in to analyze transactions.' })

  const baseUrl = Deno.env.get('INSFORGE_BASE_URL')
  if (!baseUrl) {
    console.error('INSFORGE_BASE_URL is not configured for analyze-transaction')
    return respond(500, { error: 'Analysis service is not configured.' })
  }

  let input: AnalysisRequest
  try {
    const raw = await request.text()
    if (raw.length > 16_384) return respond(413, { error: 'Request is too large.' })
    input = JSON.parse(raw) as AnalysisRequest
  } catch {
    return respond(400, { error: 'Request body must be valid JSON.' })
  }

  let transactionId: string
  let transactionType: string
  let sender: string
  let receiver: string
  let location: string
  let timestamp: string
  let amount: number
  try {
    transactionId = typeof input.transaction_id === 'string' && input.transaction_id.trim()
      ? requiredText(input.transaction_id, 'Transaction ID', 100)
      : `TXN-${crypto.randomUUID()}`
    transactionType = requiredText(input.transaction_type, 'Transaction type', 64)
    if (!transactionTypes.has(transactionType)) throw new Error('Unsupported transaction type')
    sender = requiredText(input.sender, 'Sender', 200)
    receiver = requiredText(input.receiver, 'Receiver', 200)
    location = requiredText(input.transaction_location, 'Location', 200)
    const timestampValue = requiredText(input.transaction_timestamp, 'Transaction timestamp', 64)
    const parsedTimestamp = new Date(timestampValue)
    if (Number.isNaN(parsedTimestamp.getTime())) throw new Error('Transaction timestamp is invalid')
    timestamp = parsedTimestamp.toISOString()
    amount = Number(input.transaction_amount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
      throw new Error('Transaction amount must be greater than zero and no more than 1,000,000,000')
    }
  } catch (error) {
    return respond(400, { error: error instanceof Error ? error.message : 'Transaction details are invalid.' })
  }

  const client = createClient({ baseUrl, accessToken })
  const { data: session, error: authError } = await client.auth.getCurrentUser()
  if (authError || !session?.user?.id) return respond(401, { error: 'Your session has expired. Please sign in again.' })

  const { data, error } = await client.database.rpc('save_fraud_analysis', {
    p_transaction_id: transactionId,
    p_transaction_amount: amount,
    p_transaction_type: transactionType,
    p_sender: sender,
    p_receiver: receiver,
    p_transaction_timestamp: timestamp,
    p_transaction_location: location,
  })

  if (error) {
    if (error.message.includes('transactions_user_id_transaction_id_key')) {
      return respond(409, { error: 'A transaction with this ID has already been analyzed.' })
    }
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return respond(error.statusCode, { error: error.message })
    }
    console.error('Unable to persist fraud analysis', error.message)
    return respond(500, { error: 'The transaction could not be analyzed. Please try again.' })
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('Fraud analysis RPC returned an invalid response')
    return respond(502, { error: 'The analysis service returned an invalid result.' })
  }

  return respond(201, {
    ...(data as Record<string, unknown>),
    analysis_engine: 'configurable-demo-rules',
    verified_finding: false,
  })
}
