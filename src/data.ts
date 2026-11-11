export type TransactionStatus = 'Legitimate' | 'Suspicious' | 'Fraudulent'
export type RiskLevel = 'Low' | 'Medium' | 'High'

export type Transaction = {
  id: string
  recordId?: string
  amount: number
  type: string
  sender: string
  receiver: string
  time: string
  timestamp?: string
  location: string
  score: number
  status: TransactionStatus
  reasons?: string[]
  explanation?: string
  analysisTimestamp?: string
}

export const initialTransactions: Transaction[] = [
  { id: 'TXN-8492-1103', amount: 2480, type: 'Online payment', sender: 'Olivia Chen', receiver: 'Northstar Goods', time: '10:42:18 AM', location: 'San Francisco, US', score: 12, status: 'Legitimate' },
  { id: 'TXN-8492-1098', amount: 8750, type: 'Wire transfer', sender: 'Marcus Reid', receiver: 'Unknown recipient', time: '10:38:05 AM', location: 'Lagos, NG', score: 94, status: 'Fraudulent' },
  { id: 'TXN-8492-1087', amount: 1250, type: 'Card payment', sender: 'Ava Patel', receiver: 'Studio Forma', time: '10:31:42 AM', location: 'London, UK', score: 28, status: 'Legitimate' },
  { id: 'TXN-8492-1076', amount: 6200, type: 'Bank transfer', sender: 'Noah Williams', receiver: 'QuickCash Ltd', time: '10:24:11 AM', location: 'Bucharest, RO', score: 76, status: 'Suspicious' },
  { id: 'TXN-8492-1065', amount: 84.5, type: 'Online payment', sender: 'Sophia Kim', receiver: 'Daily Market', time: '10:19:36 AM', location: 'Seattle, US', score: 8, status: 'Legitimate' },
  { id: 'TXN-8492-1051', amount: 14900, type: 'Wire transfer', sender: 'Ethan Brooks', receiver: 'Unverified wallet', time: '10:12:09 AM', location: 'Singapore, SG', score: 89, status: 'Fraudulent' },
  { id: 'TXN-8492-1039', amount: 340, type: 'Card payment', sender: 'Isabella Garcia', receiver: 'Cloudnine Cafe', time: '10:05:54 AM', location: 'Austin, US', score: 19, status: 'Legitimate' },
  { id: 'TXN-8492-1022', amount: 3950, type: 'International transfer', sender: 'Liam Foster', receiver: 'Payday Services', time: '09:58:27 AM', location: 'Warsaw, PL', score: 68, status: 'Suspicious' },
]

export const volumeData = [
  { day: 'Mon', transactions: 2180, flagged: 162 },
  { day: 'Tue', transactions: 2850, flagged: 208 },
  { day: 'Wed', transactions: 2440, flagged: 184 },
  { day: 'Thu', transactions: 3260, flagged: 246 },
  { day: 'Fri', transactions: 2980, flagged: 221 },
  { day: 'Sat', transactions: 3740, flagged: 302 },
  { day: 'Sun', transactions: 3410, flagged: 267 },
]

export const initialAlerts = [
  { id: 'ALT-0318', transactionId: 'TXN-8492-1098', amount: 8750, location: 'Lagos, NG', score: 94, severity: 'Critical', time: '2 min ago', status: 'Needs review', reason: 'Unusual destination and high-value transfer' },
  { id: 'ALT-0317', transactionId: 'TXN-8492-1051', amount: 14900, location: 'Singapore, SG', score: 89, severity: 'Critical', time: '8 min ago', status: 'Needs review', reason: 'New recipient · amount exceeds usual pattern' },
  { id: 'ALT-0316', transactionId: 'TXN-8492-1076', amount: 6200, location: 'Bucharest, RO', score: 76, severity: 'Elevated', time: '16 min ago', status: 'Investigating', reason: 'Location differs from recent account activity' },
  { id: 'ALT-0315', transactionId: 'TXN-8492-1022', amount: 3950, location: 'Warsaw, PL', score: 68, severity: 'Elevated', time: '31 min ago', status: 'Needs review', reason: 'First-time international payment recipient' },
  { id: 'ALT-0314', transactionId: 'TXN-8491-9981', amount: 2850, location: 'Prague, CZ', score: 72, severity: 'Elevated', time: '1 day ago', status: 'Acknowledged', reason: 'Unusual spending pattern for this account' },
]

export const currency = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount)
