import { requireInsForge } from './insforge'
import type { RiskLevel, Transaction, TransactionStatus } from '../data'

const transactionColumns = [
  'id', 'transaction_id', 'transaction_amount', 'transaction_type', 'sender', 'receiver',
  'transaction_timestamp', 'transaction_location', 'fraud_probability', 'risk_level',
  'transaction_status', 'analysis_result', 'created_at',
].join(',')

export type DashboardAnalytics = {
  total_transactions: number
  suspicious_transactions: number
  fraudulent_transactions: number
  legitimate_transactions: number
  flagged_transactions: number
  potential_loss_flagged: number
  fraud_detection_accuracy: number | null
  trend: { day: string; transactions: number; flagged: number }[]
}

export type UserProfile = {
  full_name: string
  preferences: {
    critical: boolean
    elevated: boolean
    daily: boolean
    sound: boolean
  }
}

export type FraudAlert = {
  id: string
  transaction_id: string
  alert_title: string
  alert_description: string
  severity: RiskLevel
  alert_status: 'Needs review' | 'Investigating' | 'Acknowledged'
  created_at: string
  acknowledged_at: string | null
  time: string
  amount: number
  location: string
  score: number
  transactionCode: string
}

export type TransactionPage = {
  transactions: Transaction[]
  count: number
}

export type TransactionQuery = {
  search?: string
  status?: TransactionStatus | 'All statuses'
  risk?: RiskLevel | 'All risk levels'
  date?: 'All dates' | 'Last 24 hours' | 'Last 7 days' | 'Last 30 days'
  sort?: 'newest' | 'oldest' | 'amount-high' | 'amount-low'
  page?: number
  pageSize?: number
}

export type AnalyzeRequest = {
  transactionId: string
  amount: number
  type: string
  sender: string
  receiver: string
  timestamp: string
  location: string
}

export type AnalysisResult = {
  id: string
  transaction_id: string
  fraud_probability: number
  risk_level: RiskLevel
  transaction_status: TransactionStatus
  suspicious_indicators: string[]
  explanation: string
  analysis_timestamp: string
  analysis_engine: string
  verified_finding: false
}

type TransactionRow = {
  id: string
  transaction_id: string
  transaction_amount: number
  transaction_type: string
  sender: string
  receiver: string
  transaction_timestamp: string
  transaction_location: string
  fraud_probability: number
  risk_level: RiskLevel
  transaction_status: TransactionStatus
  analysis_result: {
    suspicious_indicators?: string[]
    explanation?: string
    analysis_timestamp?: string
  } | null
  created_at: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Transaction response is missing a valid ${field}.`)
  return value
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    throw new Error(`Transaction response is missing a valid ${field}.`)
  }
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`Transaction response is missing a valid ${field}.`)
  return parsed
}

function parseTransactionRow(value: unknown): TransactionRow {
  if (!isRecord(value)) throw new Error('Transaction response contains an invalid row.')
  const status = value.transaction_status
  const risk = value.risk_level
  if (status !== 'Legitimate' && status !== 'Suspicious' && status !== 'Fraudulent') {
    throw new Error('Transaction response contains an unknown status.')
  }
  if (risk !== 'Low' && risk !== 'Medium' && risk !== 'High') {
    throw new Error('Transaction response contains an unknown risk level.')
  }
  let analysisResult: TransactionRow['analysis_result'] = null
  if (value.analysis_result !== null && value.analysis_result !== undefined) {
    if (!isRecord(value.analysis_result)) throw new Error('Transaction response contains invalid analysis details.')
    const indicators = value.analysis_result.suspicious_indicators
    if (indicators !== undefined && (!Array.isArray(indicators) || !indicators.every((item) => typeof item === 'string'))) {
      throw new Error('Transaction response contains invalid analysis indicators.')
    }
    const parsedIndicators = Array.isArray(indicators)
      ? indicators.filter((item): item is string => typeof item === 'string')
      : undefined
    analysisResult = {
      suspicious_indicators: parsedIndicators,
      explanation: typeof value.analysis_result.explanation === 'string' ? value.analysis_result.explanation : undefined,
      analysis_timestamp: typeof value.analysis_result.analysis_timestamp === 'string' ? value.analysis_result.analysis_timestamp : undefined,
    }
  }
  return {
    id: requiredString(value.id, 'record ID'),
    transaction_id: requiredString(value.transaction_id, 'transaction ID'),
    transaction_amount: requiredNumber(value.transaction_amount, 'amount'),
    transaction_type: requiredString(value.transaction_type, 'type'),
    sender: requiredString(value.sender, 'sender'),
    receiver: requiredString(value.receiver, 'receiver'),
    transaction_timestamp: requiredString(value.transaction_timestamp, 'timestamp'),
    transaction_location: requiredString(value.transaction_location, 'location'),
    fraud_probability: requiredNumber(value.fraud_probability, 'fraud probability'),
    risk_level: risk,
    transaction_status: status,
    analysis_result: analysisResult,
    created_at: requiredString(value.created_at, 'creation timestamp'),
  }
}

function parseTransactionRows(value: unknown): TransactionRow[] {
  if (!Array.isArray(value)) throw new Error('Transaction query returned an invalid response.')
  return value.map(parseTransactionRow)
}

function parsePreferences(value: unknown): UserProfile['preferences'] {
  if (!isRecord(value)) throw new Error('Profile preferences are invalid.')
  const { critical, elevated, daily, sound } = value
  if (typeof critical !== 'boolean' || typeof elevated !== 'boolean' || typeof daily !== 'boolean' || typeof sound !== 'boolean') {
    throw new Error('Profile preferences are invalid.')
  }
  return { critical, elevated, daily, sound }
}

function throwIfError(error: { message: string } | null, operation: string): void {
  if (error) throw new Error(`${operation}: ${error.message}`)
}

function mapTransaction(row: TransactionRow): Transaction {
  return {
    id: row.transaction_id,
    recordId: row.id,
    amount: Number(row.transaction_amount),
    type: row.transaction_type,
    sender: row.sender,
    receiver: row.receiver,
    time: new Date(row.transaction_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: row.transaction_timestamp,
    location: row.transaction_location,
    score: Number(row.fraud_probability),
    status: row.transaction_status,
    reasons: row.analysis_result?.suspicious_indicators ?? [],
    explanation: row.analysis_result?.explanation ?? '',
    analysisTimestamp: row.analysis_result?.analysis_timestamp ?? row.created_at,
  }
}

export async function fetchTransactions(query: TransactionQuery = {}): Promise<TransactionPage> {
  const client = requireInsForge()
  const pageSize = Math.min(Math.max(query.pageSize ?? 25, 1), 100)
  const page = Math.max(query.page ?? 1, 1)
  let request = client.database
    .from('transactions')
    .select(transactionColumns, { count: 'exact' })

  const search = query.search?.trim()
  if (search) {
    const pattern = `%${search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_').replaceAll('"', '\\"')}%`
    const quotedPattern = `"${pattern}"`
    request = request.or([
      `transaction_id.ilike.${quotedPattern}`,
      `sender.ilike.${quotedPattern}`,
      `receiver.ilike.${quotedPattern}`,
      `transaction_location.ilike.${quotedPattern}`,
    ].join(','))
  }
  if (query.status && query.status !== 'All statuses') request = request.eq('transaction_status', query.status)
  if (query.risk && query.risk !== 'All risk levels') request = request.eq('risk_level', query.risk)
  if (query.date && query.date !== 'All dates') {
    const days = query.date === 'Last 24 hours' ? 1 : query.date === 'Last 7 days' ? 7 : 30
    request = request.gte('transaction_timestamp', new Date(Date.now() - days * 86_400_000).toISOString())
  }
  if (query.sort === 'amount-high') request = request.order('transaction_amount', { ascending: false })
  else if (query.sort === 'amount-low') request = request.order('transaction_amount', { ascending: true })
  else request = request.order('transaction_timestamp', { ascending: query.sort === 'oldest' })
  request = request.order('id', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1)

  const { data, count, error } = await request
  throwIfError(error, 'Could not load transactions')
  return { transactions: parseTransactionRows(data ?? []).map(mapTransaction), count: count ?? 0 }
}

export async function fetchRecentTransactions(limit = 5): Promise<Transaction[]> {
  const client = requireInsForge()
  const { data, error } = await client.database
    .from('transactions')
    .select(transactionColumns)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
  throwIfError(error, 'Could not load recent transactions')
  return parseTransactionRows(data ?? []).map(mapTransaction)
}

export async function fetchTransactionByRecordId(recordId: string): Promise<Transaction> {
  const client = requireInsForge()
  const { data, error } = await client.database
    .from('transactions')
    .select(transactionColumns)
    .eq('id', recordId)
    .single()
  throwIfError(error, 'Could not load transaction details')
  if (!data) throw new Error('Transaction was not found.')
  return mapTransaction(parseTransactionRow(data))
}

export async function fetchAnalytics(days = 7): Promise<DashboardAnalytics> {
  const client = requireInsForge()
  const { data, error } = await client.database.rpc('get_fraudshield_analytics', { p_days: days })
  throwIfError(error, 'Could not load dashboard analytics')
  if (!isRecord(data) || !Array.isArray(data.trend)) {
    throw new Error('Dashboard analytics returned an invalid response.')
  }
  const accuracy = data.fraud_detection_accuracy
  if (accuracy !== null && accuracy !== undefined && !Number.isFinite(Number(accuracy))) {
    throw new Error('Dashboard analytics returned an invalid accuracy value.')
  }
  const trend = data.trend.map((item) => {
    if (!isRecord(item)) throw new Error('Dashboard analytics returned an invalid trend row.')
    return {
      day: requiredString(item.day, 'trend day'),
      transactions: requiredNumber(item.transactions, 'trend transaction count'),
      flagged: requiredNumber(item.flagged, 'trend flagged count'),
    }
  })
  return {
    total_transactions: requiredNumber(data.total_transactions, 'total transaction count'),
    suspicious_transactions: requiredNumber(data.suspicious_transactions, 'suspicious transaction count'),
    fraudulent_transactions: requiredNumber(data.fraudulent_transactions, 'fraudulent transaction count'),
    legitimate_transactions: requiredNumber(data.legitimate_transactions, 'legitimate transaction count'),
    flagged_transactions: requiredNumber(data.flagged_transactions, 'flagged transaction count'),
    potential_loss_flagged: requiredNumber(data.potential_loss_flagged, 'flagged transaction value'),
    fraud_detection_accuracy: accuracy === null || accuracy === undefined ? null : Number(accuracy),
    trend,
  }
}

export async function fetchAlerts(limit = 100): Promise<FraudAlert[]> {
  const client = requireInsForge()
  const { data, error } = await client.database
    .from('fraud_alerts')
    .select('id, transaction_id, alert_title, alert_description, severity, alert_status, created_at, acknowledged_at')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
  throwIfError(error, 'Could not load fraud alerts')

  if (!Array.isArray(data)) throw new Error('Fraud alert query returned an invalid response.')
  const alertRows = data.map((value): Omit<FraudAlert, 'amount' | 'location' | 'score' | 'transactionCode' | 'time'> => {
    if (!isRecord(value)) throw new Error('Fraud alert query returned an invalid row.')
    const severity = value.severity
    const alertStatus = value.alert_status
    const acknowledgedAt = value.acknowledged_at
    if (severity !== 'Low' && severity !== 'Medium' && severity !== 'High') throw new Error('Fraud alert has an unknown severity.')
    if (alertStatus !== 'Needs review' && alertStatus !== 'Investigating' && alertStatus !== 'Acknowledged') {
      throw new Error('Fraud alert has an unknown status.')
    }
    if (acknowledgedAt !== null && acknowledgedAt !== undefined && typeof acknowledgedAt !== 'string') {
      throw new Error('Fraud alert has an invalid acknowledgement timestamp.')
    }
    return {
      id: requiredString(value.id, 'alert ID'),
      transaction_id: requiredString(value.transaction_id, 'alert transaction ID'),
      alert_title: requiredString(value.alert_title, 'alert title'),
      alert_description: requiredString(value.alert_description, 'alert description'),
      severity,
      alert_status: alertStatus,
      created_at: requiredString(value.created_at, 'alert creation timestamp'),
      acknowledged_at: typeof acknowledgedAt === 'string' ? acknowledgedAt : null,
    }
  })
  if (!alertRows.length) return []
  const transactionIds = [...new Set(alertRows.map((alert) => alert.transaction_id))]
  const { data: transactionData, error: transactionError } = await client.database
    .from('transactions')
    .select('id, transaction_id, transaction_amount, transaction_location, fraud_probability')
    .in('id', transactionIds)
  throwIfError(transactionError, 'Could not load alert transaction details')
  if (!Array.isArray(transactionData)) throw new Error('Alert transaction lookup returned an invalid response.')
  const details = new Map(transactionData.map((row) => {
    if (!isRecord(row)) throw new Error('Alert transaction lookup returned an invalid row.')
    const item = {
      id: requiredString(row.id, 'record ID'),
      transaction_id: requiredString(row.transaction_id, 'transaction ID'),
      transaction_amount: requiredNumber(row.transaction_amount, 'amount'),
      transaction_location: requiredString(row.transaction_location, 'location'),
      fraud_probability: requiredNumber(row.fraud_probability, 'fraud probability'),
    }
    return [item.id, item]
  }))

  return alertRows.flatMap((alert) => {
    const transaction = details.get(alert.transaction_id)
    if (!transaction) return []
    return [{
      ...alert,
      amount: Number(transaction.transaction_amount),
      location: transaction.transaction_location,
      score: Number(transaction.fraud_probability),
      transactionCode: transaction.transaction_id,
      time: relativeTime(alert.created_at),
    }]
  })
}

function relativeTime(timestamp: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

export async function updateAlertStatus(id: string, status: FraudAlert['alert_status']): Promise<void> {
  const client = requireInsForge()
  const { error } = await client.database
    .from('fraud_alerts')
    .update({ alert_status: status })
    .eq('id', id)
    .select('id')
    .single()
  throwIfError(error, 'Could not update alert')
}

export async function analyzeTransaction(input: AnalyzeRequest): Promise<AnalysisResult> {
  const client = requireInsForge()
  const { data, error } = await client.functions.invoke('analyze-transaction', {
    body: {
      transaction_id: input.transactionId,
      transaction_amount: input.amount,
      transaction_type: input.type,
      sender: input.sender,
      receiver: input.receiver,
      transaction_timestamp: input.timestamp,
      transaction_location: input.location,
    },
  })
  throwIfError(error, 'Transaction analysis failed')
  if (!isRecord(data)) {
    throw new Error('Transaction analysis returned an invalid response.')
  }
  const risk = data.risk_level
  const status = data.transaction_status
  const indicators = data.suspicious_indicators
  if (risk !== 'Low' && risk !== 'Medium' && risk !== 'High') throw new Error('Transaction analysis returned an invalid risk level.')
  if (status !== 'Legitimate' && status !== 'Suspicious' && status !== 'Fraudulent') throw new Error('Transaction analysis returned an invalid status.')
  if (!Array.isArray(indicators) || !indicators.every((indicator) => typeof indicator === 'string')) {
    throw new Error('Transaction analysis returned invalid risk indicators.')
  }
  if (data.verified_finding !== false) throw new Error('Transaction analysis did not identify itself as a simulated prediction.')
  return {
    id: requiredString(data.id, 'analysis record ID'),
    transaction_id: requiredString(data.transaction_id, 'transaction ID'),
    fraud_probability: requiredNumber(data.fraud_probability, 'fraud probability'),
    risk_level: risk,
    transaction_status: status,
    suspicious_indicators: indicators.filter((indicator): indicator is string => typeof indicator === 'string'),
    explanation: requiredString(data.explanation, 'analysis explanation'),
    analysis_timestamp: requiredString(data.analysis_timestamp, 'analysis timestamp'),
    analysis_engine: requiredString(data.analysis_engine, 'analysis engine'),
    verified_finding: false,
  }
}

export async function ensureUserProfile(userId: string, fullName: string): Promise<UserProfile> {
  const client = requireInsForge()
  const { data, error } = await client.database
    .from('user_profiles')
    .select('full_name, preferences')
    .eq('user_id', userId)
    .maybeSingle()
  throwIfError(error, 'Could not load profile')
  if (data) {
    if (!isRecord(data)) throw new Error('Profile response is invalid.')
    const profile: UserProfile = {
      full_name: requiredString(data.full_name, 'profile name'),
      preferences: parsePreferences(data.preferences),
    }
    if (fullName && profile.full_name !== fullName) {
      const { error: updateError } = await client.database
        .from('user_profiles')
        .update({ full_name: fullName })
        .eq('user_id', userId)
      throwIfError(updateError, 'Could not synchronize profile name')
      return { ...profile, full_name: fullName }
    }
    return profile
  }

  const { data: created, error: insertError } = await client.database
    .from('user_profiles')
    .insert([{ user_id: userId, full_name: fullName }])
    .select('full_name, preferences')
    .single()
  throwIfError(insertError, 'Could not create profile')
  if (!isRecord(created)) throw new Error('Created profile response is invalid.')
  return {
    full_name: requiredString(created.full_name, 'profile name'),
    preferences: parsePreferences(created.preferences),
  }
}

export async function updateUserProfile(userId: string, profile: UserProfile): Promise<void> {
  const client = requireInsForge()
  const { error } = await client.database
    .from('user_profiles')
    .update({ full_name: profile.full_name, preferences: profile.preferences })
    .eq('user_id', userId)
  throwIfError(error, 'Could not save profile settings')
  const { error: authError } = await client.auth.setProfile({ name: profile.full_name })
  throwIfError(authError, 'Could not update authentication profile')
}

export async function exportTransactionReport(userId: string, transactions: Transaction[]): Promise<void> {
  const client = requireInsForge()
  const rows = [
    ['Transaction ID', 'Amount', 'Type', 'Sender', 'Receiver', 'Location', 'Timestamp', 'Risk probability', 'Risk level', 'Status'],
    ...transactions.map((transaction) => [
      transaction.id,
      transaction.amount,
      transaction.type,
      transaction.sender,
      transaction.receiver,
      transaction.location,
      transaction.timestamp ?? transaction.time,
      transaction.score,
      transaction.score >= 65 ? 'High' : transaction.score >= 35 ? 'Medium' : 'Low',
      transaction.status,
    ]),
  ]
  const csv = rows.map((row) => row.map((field) => {
    const text = String(field)
    const spreadsheetSafe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
    return `"${spreadsheetSafe.replaceAll('"', '""')}"`
  }).join(',')).join('\n')
  const fileName = `fraudshield-transactions-${new Date().toISOString().slice(0, 10)}.csv`
  const key = `${userId}/reports/${crypto.randomUUID()}-${fileName}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const { data: uploaded, error: uploadError } = await client.storage
    .from('fraudshield-files')
    .upload(key, blob)
  throwIfError(uploadError, 'Could not upload report')
  if (!uploaded) throw new Error('Report upload returned no file information.')

  const { error: metadataError } = await client.database.from('user_files').insert([{
    user_id: userId,
    object_key: uploaded.key,
    file_name: fileName,
    mime_type: 'text/csv',
    file_size: blob.size,
    purpose: 'transaction-report',
    file_url: uploaded.url,
  }])
  if (metadataError) {
    const { error: cleanupError } = await client.storage.from('fraudshield-files').remove(uploaded.key)
    if (cleanupError) {
      throw new Error(`Could not save report metadata (${metadataError.message}); uploaded file cleanup also failed (${cleanupError.message}).`)
    }
    throw new Error(`Could not save report metadata: ${metadataError.message}`)
  }

  const { data: signed, error: signedError } = await client.storage
    .from('fraudshield-files')
    .createSignedUrl(uploaded.key, 60)
  throwIfError(signedError, 'Could not create secure report download')
  if (!signed?.signedUrl) throw new Error('Report download URL was not returned.')
  const downloadResponse = await fetch(signed.signedUrl)
  if (!downloadResponse.ok) throw new Error(`Could not download exported report (${downloadResponse.status}).`)
  const downloaded = await downloadResponse.blob()
  if (!downloaded) throw new Error('Report download returned no file.')
  const href = URL.createObjectURL(downloaded)
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.click()
  URL.revokeObjectURL(href)
}
