import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity, ArrowUpRight, Bell, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Clock3, Command, CreditCard, Download, Ellipsis,
  ExternalLink, Eye, Filter, Fingerprint, Globe2, LayoutDashboard, LockKeyhole,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Shield,
  ShieldAlert, ShieldCheck, Sparkles, Wallet, X,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { currency, type RiskLevel, type Transaction, type TransactionStatus } from './data'
import { AuthScreen, BackendSetupScreen } from './auth/AuthScreen'
import { useAuth } from './auth/AuthProvider'
import { isInsForgeConfigured, requireInsForge } from './services/insforge'
import {
  analyzeTransaction, ensureUserProfile, exportTransactionReport, fetchAlerts, fetchAnalytics,
  fetchRecentTransactions, fetchTransactionByRecordId, fetchTransactions, updateAlertStatus,
  updateUserProfile, type DashboardAnalytics, type FraudAlert, type UserProfile,
} from './services/fraudshield'
import './App.css'

type Page = 'dashboard' | 'analysis' | 'alerts' | 'analytics' | 'settings' | 'history'

const pageDetails: Record<Page, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Here’s what’s happening across your transaction network.' },
  analysis: { title: 'Transaction analysis', subtitle: 'Run a configurable demo assessment on a transaction.' },
  alerts: { title: 'Fraud alerts', subtitle: 'Review and triage transactions that need your attention.' },
  analytics: { title: 'Analytics & reports', subtitle: 'Explore patterns across your transaction activity.' },
  settings: { title: 'Settings', subtitle: 'Manage your workspace preferences and alert thresholds.' },
  history: { title: 'Transaction history', subtitle: 'Search and review every analyzed transaction.' },
}

const navigation: { page: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'analysis', label: 'Transaction analysis', icon: Fingerprint },
  { page: 'alerts', label: 'Fraud alerts', icon: ShieldAlert },
  { page: 'analytics', label: 'Analytics & reports', icon: Activity },
]

const statusClass: Record<TransactionStatus, string> = {
  Legitimate: 'status-legitimate',
  Suspicious: 'status-suspicious',
  Fraudulent: 'status-fraudulent',
}

function App() {
  const { user, loading: authLoading, error: authError, refreshUser, signOut } = useAuth()
  const [page, setPage] = useState<Page>('dashboard')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [alerts, setAlerts] = useState<FraudAlert[]>([])
  const [analytics, setAnalytics] = useState<DashboardAnalytics>({
    total_transactions: 0,
    suspicious_transactions: 0,
    fraudulent_transactions: 0,
    legitimate_transactions: 0,
    flagged_transactions: 0,
    potential_loss_flagged: 0,
    fraud_detection_accuracy: null,
    trend: [],
  })
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [historyRiskFilter, setHistoryRiskFilter] = useState('All risk levels')
  const [historyDateFilter, setHistoryDateFilter] = useState('All dates')
  const [historySort, setHistorySort] = useState<'newest' | 'oldest' | 'amount-high' | 'amount-low'>('newest')
  const [historyPage, setHistoryPage] = useState(1)
  const [historyRows, setHistoryRows] = useState<Transaction[]>([])
  const [historyCount, setHistoryCount] = useState(0)
  const [alertSearch, setAlertSearch] = useState('')
  const [riskFilter, setRiskFilter] = useState('All risk levels')
  const [alertStatusFilter, setAlertStatusFilter] = useState('All alerts')
  const [alertDateFilter, setAlertDateFilter] = useState('All dates')
  const [range, setRange] = useState('7 days')
  const [toast, setToast] = useState('')
  const [dataError, setDataError] = useState('')
  const [dataLoading, setDataLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [currentTime] = useState(() => Date.now())

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }, [])

  const navigate = (next: Page) => {
    setPage(next)
    setSearch('')
    setMobileMenu(false)
    if (next === 'history') setHistoryPage(1)
  }

  const rangeDays = range === '24 hours' ? 1 : range === '30 days' ? 30 : 7

  useEffect(() => {
    if (!user) {
      setTransactions([])
      setAlerts([])
      setProfile(null)
      setAnalytics({
        total_transactions: 0, suspicious_transactions: 0, fraudulent_transactions: 0,
        legitimate_transactions: 0, flagged_transactions: 0, potential_loss_flagged: 0,
        fraud_detection_accuracy: null, trend: [],
      })
      return
    }
    let active = true
    setDataLoading(true)
    setDataError('')
    void Promise.all([
      fetchRecentTransactions(5),
      fetchAlerts(),
      fetchAnalytics(rangeDays),
      ensureUserProfile(user.id, user.name || user.email.split('@')[0]),
    ]).then(([recent, activeAlerts, dashboardAnalytics, userProfile]) => {
      if (!active) return
      setTransactions(recent)
      setAlerts(activeAlerts)
      setAnalytics(dashboardAnalytics)
      setProfile(userProfile)
      setDataLoading(false)
    }).catch((reason: unknown) => {
      if (!active) return
      setDataError(reason instanceof Error ? reason.message : 'Could not load your workspace data.')
      setDataLoading(false)
    })
    return () => { active = false }
  }, [user, rangeDays])

  useEffect(() => {
    if (!user || page !== 'history') return
    let active = true
    const timer = window.setTimeout(() => {
      void fetchTransactions({
        search,
        status: statusFilter as TransactionStatus | 'All statuses',
        risk: historyRiskFilter as RiskLevel | 'All risk levels',
        date: historyDateFilter as 'All dates' | 'Last 24 hours' | 'Last 7 days' | 'Last 30 days',
        sort: historySort,
        page: historyPage,
        pageSize: 10,
      }).then((result) => {
        if (!active) return
        setHistoryRows(result.transactions)
        setHistoryCount(result.count)
        setDataError('')
      }).catch((reason: unknown) => {
        if (!active) return
        setDataError(reason instanceof Error ? reason.message : 'Could not load transaction history.')
      })
    }, search ? 180 : 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [user, page, search, statusFilter, historyRiskFilter, historyDateFilter, historySort, historyPage])

  const filteredAlerts = useMemo(() => alerts.filter((alert) => {
    const query = alertSearch.trim().toLowerCase()
    const matchesSearch = !query || [alert.transactionCode, alert.alert_title, alert.alert_description, alert.location].some((value) => value.toLowerCase().includes(query))
    const matchesRisk = riskFilter === 'All risk levels' || alert.severity === riskFilter
    const matchesStatus = alertStatusFilter === 'All alerts' || alert.alert_status === alertStatusFilter
    const ageInMs = currentTime - new Date(alert.created_at).getTime()
    const matchesDate = alertDateFilter === 'All dates' || (alertDateFilter === 'Last 24 hours' ? ageInMs <= 86_400_000 : ageInMs <= 7 * 86_400_000)
    return matchesSearch && matchesRisk && matchesStatus && matchesDate
  }), [alerts, alertSearch, riskFilter, alertStatusFilter, alertDateFilter, currentTime])

  const reloadAlerts = useCallback(async () => setAlerts(await fetchAlerts()), [])

  const resolveAlert = async (id: string, nextStatus: FraudAlert['alert_status']) => {
    try {
      await updateAlertStatus(id, nextStatus)
      await reloadAlerts()
      showToast(nextStatus === 'Acknowledged' ? 'Alert acknowledged' : 'Investigation started')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Could not update alert.')
    }
  }

  const exportTransactions = async () => {
    if (!user || exporting) return
    setExporting(true)
    try {
      const filters = {
        search,
        status: statusFilter as TransactionStatus | 'All statuses',
        risk: historyRiskFilter as RiskLevel | 'All risk levels',
        date: historyDateFilter as 'All dates' | 'Last 24 hours' | 'Last 7 days' | 'Last 30 days',
        sort: historySort,
        pageSize: 100,
      }
      const firstPage = await fetchTransactions({ ...filters, page: 1 })
      const allRows = [...firstPage.transactions]
      for (let pageNumber = 2; allRows.length < firstPage.count; pageNumber += 1) {
        const nextPage = await fetchTransactions({ ...filters, page: pageNumber })
        if (!nextPage.transactions.length) break
        allRows.push(...nextPage.transactions)
      }
      await exportTransactionReport(user.id, allRows)
      showToast('Report saved privately and downloaded')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Could not export transaction report.')
    } finally {
      setExporting(false)
    }
  }

  const openTransaction = (transaction: Transaction) => setSelected(transaction)
  const openAlertTransaction = async (alert: FraudAlert) => {
    try {
      setSelected(await fetchTransactionByRecordId(alert.transaction_id))
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Could not load transaction details.')
    }
  }

  const saveSettings = async (nextProfile: UserProfile) => {
    if (!user) return
    await updateUserProfile(user.id, nextProfile)
    setProfile(nextProfile)
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      setPage('dashboard')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Could not sign out.')
    }
  }

  useEffect(() => {
    if (!user) return
    let active = true
    const client = requireInsForge()
    const channel = `user:${user.id}`
    const handleAlertEvent = () => {
      void reloadAlerts().catch((reason: unknown) => {
        if (active) showToast(reason instanceof Error ? reason.message : 'Could not refresh fraud alerts.')
      })
    }
    void (async () => {
      await client.realtime.connect()
      if (!active) return
      const subscription = await client.realtime.subscribe(channel)
      if (!subscription.ok) throw new Error(subscription.error?.message ?? 'Could not subscribe to fraud alerts.')
      if (!active) {
        client.realtime.unsubscribe(channel)
        return
      }
      client.realtime.on('fraud_alert_changed', handleAlertEvent)
    })().catch((reason: unknown) => {
      if (active) showToast(reason instanceof Error ? reason.message : 'Realtime alerts are unavailable.')
    })
    return () => {
      active = false
      client.realtime.off('fraud_alert_changed', handleAlertEvent)
      client.realtime.unsubscribe(channel)
      client.realtime.disconnect()
    }
  }, [user, reloadAlerts, showToast])

  if (!isInsForgeConfigured) return <BackendSetupScreen />
  if (authLoading) return <div className="auth-loading"><div className="brand-mark"><Shield size={20} /></div><span>Restoring secure session…</span></div>
  if (!user) return <AuthScreen key={authError} onAuthenticated={refreshUser} initialError={authError} />
  const displayName = profile?.full_name || user.name || user.email.split('@')[0]
  const displayInitials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileMenu && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)} />}
      <aside className={`sidebar ${mobileMenu ? 'mobile-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><Shield size={20} strokeWidth={2.2} /><span /></div>
          {!collapsed && <span className="brand-name">fraud<span>shield</span></span>}
          <button className="icon-button sidebar-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <button className="icon-button mobile-close" aria-label="Close menu" onClick={() => setMobileMenu(false)}><X size={18} /></button>
        </div>
        {!collapsed && <div className="workspace-switch"><div className="workspace-avatar">N</div><div className="workspace-copy"><strong>Northstar Finance</strong><small>Pro workspace</small></div><ChevronDown size={15} /></div>}
        <div className="nav-section-label">{!collapsed && 'WORKSPACE'}</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ page: target, label, icon: Icon }) => (
            <button key={target} title={collapsed ? label : undefined} className={`nav-item ${page === target ? 'active' : ''}`} onClick={() => navigate(target)}>
              <Icon size={18} /><span>{label}</span>{target === 'alerts' && !collapsed && alerts.some((alert) => alert.alert_status === 'Needs review') && <span className="nav-count">{alerts.filter((alert) => alert.alert_status === 'Needs review').length}</span>}
            </button>
          ))}
          <button title={collapsed ? 'Settings' : undefined} className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => navigate('settings')}><Settings size={18} /><span>Settings</span></button>
        </nav>
        {!collapsed && <div className="sidebar-bottom">
          <div className="upgrade-card"><div className="upgrade-icon"><Sparkles size={16} /></div><strong>Smarter protection</strong><p>Manage your personal alert preferences.</p><button onClick={() => navigate('settings')}>View settings <ArrowUpRight size={13} /></button></div>
          <div className="sidebar-help"><CircleHelp size={15} /><span>Help center</span><ExternalLink size={12} /></div>
          <div className="profile-row"><div className="profile-avatar">{displayInitials}</div><div className="profile-copy"><strong>{displayName}</strong><small>{user.email}</small></div><button className="icon-button signout-button" title="Sign out" aria-label="Sign out" onClick={handleSignOut}><LogOut size={15} /></button></div>
        </div>}
        {collapsed && <button className="collapsed-profile" title="Sign out" aria-label="Sign out" onClick={handleSignOut}><span>{displayInitials}</span></button>}
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileMenu(true)}><Menu size={19} /></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{pageDetails[page].title.replace('Good morning, Alex', 'Dashboard')}</strong></div>
          <div className="topbar-actions">
            <div className="environment-pill"><span /> Simulation mode</div>
            <button className="icon-button search-shortcut" aria-label="Search transactions" onClick={() => { navigate('history'); setTimeout(() => document.getElementById('transaction-search')?.focus(), 0) }}><Search size={17} /><kbd>⌘ K</kbd></button>
            <button className="icon-button notification-button" aria-label="View fraud alerts" onClick={() => navigate('alerts')}><Bell size={18} /><i /></button>
            <button className="topbar-avatar topbar-profile-button" title={`Signed in as ${user.email}`} onClick={() => navigate('settings')}>{displayInitials}</button>
          </div>
        </header>

        <section className="page-content">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-dot" /> FRAUDSHIELD OVERVIEW</div><h1>{pageDetails[page].title}</h1><p>{pageDetails[page].subtitle}</p></div>
            {page === 'dashboard' && <button className="button button-primary heading-button" onClick={() => navigate('analysis')}><Plus size={16} /> Analyze transaction</button>}
            {page === 'history' && <button className="button button-secondary heading-button" disabled={exporting} onClick={() => void exportTransactions()}>{exporting ? <span className="button-spinner" /> : <Download size={15} />} Export CSV</button>}
            {page === 'alerts' && <div className="live-indicator"><span className="pulse-dot" /> Live monitoring</div>}
          </div>
          <div className="demo-notice"><Sparkles size={14} /><span><strong>Demo environment.</strong> Predictions and alerts are simulated for demonstration and are not verified fraud findings.</span><button aria-label="Dismiss notice" onClick={(event) => event.currentTarget.parentElement?.remove()}><X size={15} /></button></div>
          {dataError && <div className="data-error" role="alert"><span>{dataError}</span><button className="button button-secondary" onClick={() => window.location.reload()}>Reload workspace</button></div>}

          <AnimatePresence mode="wait">
            <motion.div key={page} className="page-transition" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
              {page === 'dashboard' && <Dashboard transactions={transactions} analytics={analytics} navigate={navigate} openTransaction={openTransaction} range={range} setRange={setRange} />}
              {page === 'analysis' && <AnalysisPage onAnalyzed={async () => {
                const [recent, activeAlerts, dashboardAnalytics] = await Promise.all([fetchRecentTransactions(5), fetchAlerts(), fetchAnalytics(rangeDays)])
                setTransactions(recent)
                setAlerts(activeAlerts)
                setAnalytics(dashboardAnalytics)
                showToast('Transaction analysis saved')
              }} />}
              {page === 'alerts' && <AlertsPage alerts={filteredAlerts} search={alertSearch} setSearch={setAlertSearch} riskFilter={riskFilter} setRiskFilter={setRiskFilter} statusFilter={alertStatusFilter} setStatusFilter={setAlertStatusFilter} dateFilter={alertDateFilter} setDateFilter={setAlertDateFilter} onResolve={resolveAlert} onOpenTransaction={openAlertTransaction} />}
              {page === 'history' && <HistoryPage transactions={historyRows} totalCount={historyCount} page={historyPage} setPage={setHistoryPage} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} riskFilter={historyRiskFilter} setRiskFilter={setHistoryRiskFilter} dateFilter={historyDateFilter} setDateFilter={setHistoryDateFilter} sort={historySort} setSort={setHistorySort} openTransaction={openTransaction} onExport={() => void exportTransactions()} />}
              {page === 'analytics' && <AnalyticsPage analytics={analytics} range={range} setRange={setRange} showToast={showToast} />}
              {page === 'settings' && <SettingsPage key={profile ? `${profile.full_name}-${JSON.stringify(profile.preferences)}` : 'loading'} profile={profile} email={user.email} onSave={saveSettings} showToast={showToast} />}
            </motion.div>
          </AnimatePresence>
          {dataLoading && <div className="workspace-refresh"><span className="button-spinner" /> Syncing your workspace…</div>}
          <footer className="app-footer"><span>© FraudShield AI</span><span><span className="footer-dot" /> All systems operational</span><span>Privacy <span className="footer-separator">·</span> Terms</span></footer>
        </section>
      </main>

      <AnimatePresence>{selected && <TransactionModal transaction={selected} onClose={() => setSelected(null)} />}</AnimatePresence>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }}><Check size={16} />{toast}</motion.div>}</AnimatePresence>
    </div>
  )
}

function Dashboard({ transactions, analytics, navigate, openTransaction, range, setRange }: {
  transactions: Transaction[]; analytics: DashboardAnalytics; navigate: (page: Page) => void; openTransaction: (transaction: Transaction) => void; range: string; setRange: (range: string) => void
}) {
  const volume = analytics.trend
  const totalOutcomes = analytics.legitimate_transactions + analytics.flagged_transactions
  const legitimatePercent = totalOutcomes ? Math.round((analytics.legitimate_transactions / totalOutcomes) * 100) : 0
  const flaggedPercent = totalOutcomes ? 100 - legitimatePercent : 0
  const pieData = totalOutcomes
    ? [{ name: 'Legitimate', value: analytics.legitimate_transactions, fill: '#36d6ae' }, { name: 'Flagged', value: analytics.flagged_transactions, fill: '#8b72ff' }]
    : [{ name: 'No data', value: 1, fill: '#293148' }]
  return <>
    <div className="metric-grid">
      <MetricCard title="Transactions analyzed" value={analytics.total_transactions.toLocaleString()} change="" detail="stored in your workspace" icon={Activity} tone="violet" />
      <MetricCard title="Suspicious transactions" value={analytics.suspicious_transactions.toLocaleString()} change="" detail={`${analytics.flagged_transactions.toLocaleString()} flagged overall`} icon={ShieldAlert} tone="amber" inverse />
      <MetricCard title="Fraudulent predictions" value={analytics.fraudulent_transactions.toLocaleString()} change="Not verified" detail="demo predictions only" icon={Fingerprint} tone="cyan" pending />
      <MetricCard title="Potential loss flagged" value={currency(analytics.potential_loss_flagged)} change="" detail="sum of flagged transactions" icon={Wallet} tone="green" />
    </div>
    <div className="dashboard-grid">
      <section className="panel trend-panel">
        <div className="panel-heading"><div><h2>Transaction activity</h2><p>Volume and flagged transactions over time</p></div><div className="segmented-control">{['24 hours', '7 days', '30 days'].map((option) => <button key={option} className={range === option ? 'selected' : ''} onClick={() => setRange(option)}>{option}</button>)}</div></div>
        <div className="chart-legend"><span><i className="legend-transactions" /> Transactions</span><span><i className="legend-flagged" /> Flagged</span><span className="chart-total">{volume.reduce((sum, item) => sum + item.transactions, 0).toLocaleString()} <small>total this period</small></span></div>
        <div className="line-chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={volume} margin={{ top: 16, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#20283a" vertical={false} strokeDasharray="3 5" />
          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#78839b', fontSize: 11 }} dy={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#78839b', fontSize: 11 }} tickFormatter={(value: number) => `${value / 1000}k`} />
          <Tooltip content={<ChartTooltip />} />
          <Line type="monotone" dataKey="transactions" name="Transactions" stroke="#8f78ff" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: '#9f8cff', stroke: '#171c2b', strokeWidth: 3 }} />
          <Line type="monotone" dataKey="flagged" name="Flagged" stroke="#42d9c0" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: '#42d9c0', stroke: '#171c2b', strokeWidth: 3 }} />
        </LineChart></ResponsiveContainer></div>
        <div className="chart-footnote"><span><ShieldCheck size={14} /> <strong>{analytics.fraud_detection_accuracy === null ? 'Accuracy not evaluated' : `${analytics.fraud_detection_accuracy}% accuracy`}</strong> <span>labeled outcomes required</span></span><span>Updated just now</span></div>
      </section>
      <section className="panel composition-panel">
        <div className="panel-heading"><div><h2>Transaction composition</h2><p>All analyzed transaction outcomes</p></div><button className="icon-button" aria-label="Transaction composition options"><Ellipsis size={18} /></button></div>
        <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={69} outerRadius={88} paddingAngle={totalOutcomes ? 5 : 0} stroke="none" cornerRadius={7} /><Tooltip content={<ChartTooltip />} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{legitimatePercent}<span>%</span></strong><small>{totalOutcomes ? 'Legitimate' : 'No transactions'}</small></div></div>
        <div className="composition-legend"><div><i className="legend-transactions" /><span>Legitimate</span><strong>{legitimatePercent}%</strong></div><div><i className="legend-flagged" /><span>Flagged for review</span><strong>{flaggedPercent}%</strong></div></div>
        <div className="composition-note"><ShieldCheck size={15} /><span>Flagged outcomes are <strong>simulated predictions</strong>, not verified findings.</span></div>
      </section>
    </div>
    <section className="panel recent-panel">
      <div className="panel-heading recent-heading"><div><h2>Recent transactions</h2><p>Latest activity across your network</p></div><div className="recent-actions"><button className="button button-quiet" onClick={() => navigate('history')}>View all transactions <ArrowUpRight size={14} /></button><button className="icon-button"><Ellipsis size={18} /></button></div></div>
      <TransactionTable transactions={transactions.slice(0, 5)} openTransaction={openTransaction} />
    </section>
  </>
}

function MetricCard({ title, value, change, detail, icon: Icon, tone, inverse = false, pending = false }: {
  title: string; value: string; change: string; detail: string; icon: typeof Activity; tone: string; inverse?: boolean; pending?: boolean
}) {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    let frame = 0
    let startedAt = 0
    const tick = (timestamp: number) => {
      if (!startedAt) startedAt = timestamp
      const next = Math.min(1, (timestamp - startedAt) / 850)
      setProgress(next)
      if (next < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  const amount = Number.parseFloat(value.replace(/[^0-9.]/g, '')) || 0
  const animatedValue = value.endsWith('k')
    ? `${(amount * progress).toFixed(1)}k`
    : value.endsWith('M')
      ? `$${(amount * progress).toFixed(2)}M`
      : value.startsWith('$')
        ? `$${Math.round(amount * progress).toLocaleString()}`
        : Math.round(amount * progress).toLocaleString()
  return <motion.div className="metric-card" whileHover={{ y: -3, transition: { duration: 0.18 } }}>
    <div className="metric-top"><span>{title}</span><div className={`metric-icon ${tone}`}><Icon size={17} /></div></div>
    <div className="metric-value">{pending ? value : animatedValue}</div>
    <div className="metric-bottom">{pending ? <span className="pending-text"><span className="pending-dot" />{change}</span> : change ? <span className={`metric-change ${inverse ? 'negative' : ''}`}><ArrowUpRight size={13} />{change}</span> : null}<span>{detail}</span></div>
    <div className={`metric-spark ${tone}`} aria-hidden="true"><svg viewBox="0 0 100 24" preserveAspectRatio="none"><path d={tone === 'amber' ? 'M0 19 C12 14 14 18 24 11 S38 14 47 7 S62 12 70 8 S87 3 100 5' : 'M0 19 C12 20 15 13 25 15 S39 6 50 10 S66 3 76 8 S90 5 100 1'} /></svg></div>
  </motion.div>
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong>{payload.map((entry) => <div key={entry.name}><i style={{ background: entry.color }} />{entry.name}<b>{entry.value.toLocaleString()}</b></div>)}</div>
}

function TransactionTable({ transactions, openTransaction }: { transactions: Transaction[]; openTransaction: (transaction: Transaction) => void }) {
  if (!transactions.length) return <div className="empty-state"><Search size={20} /><strong>No transactions found</strong><span>Try changing your search or filters.</span></div>
  return <div className="table-scroll"><table className="transaction-table"><thead><tr><th>TRANSACTION</th><th>AMOUNT</th><th>TYPE</th><th>RISK SCORE</th><th>STATUS</th><th>TIME</th><th /></tr></thead><tbody>
    {transactions.map((transaction) => <tr key={transaction.id} onClick={() => openTransaction(transaction)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') openTransaction(transaction) }}>
      <td><div className="transaction-id-cell"><div className="transaction-symbol"><CreditCard size={15} /></div><div><strong>{transaction.id}</strong><small>{transaction.sender} <span>→</span> {transaction.receiver}</small></div></div></td>
      <td className="amount-cell">{currency(transaction.amount)}</td><td>{transaction.type}</td>
      <td><div className="risk-score"><span className={`score-dot ${transaction.score >= 80 ? 'high' : transaction.score >= 55 ? 'medium' : 'low'}`} />{transaction.score}<span className="score-outof">/100</span></div></td>
      <td><span className={`status-badge ${statusClass[transaction.status]}`}><i />{transaction.status}</span></td>
      <td className="time-cell">{transaction.time}</td><td><button className="row-open" aria-label={`View ${transaction.id}`}><ChevronRight size={15} /></button></td>
    </tr>)}
  </tbody></table></div>
}

function AnalysisPage({ onAnalyzed }: { onAnalyzed: () => Promise<void> }) {
  const [form, setForm] = useState({ id: '', amount: '', type: 'Online payment', sender: '', receiver: '', time: '', location: '' })
  const [result, setResult] = useState<{ score: number; level: RiskLevel; reasons: string[]; transaction: Transaction } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const setField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }))
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const timestamp = new Date(form.time)
      if (Number.isNaN(timestamp.getTime())) throw new Error('Enter a valid transaction date and time.')
      const response = await analyzeTransaction({
        transactionId: form.id.trim() || `DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        amount: Number(form.amount),
        type: form.type,
        sender: form.sender.trim(),
        receiver: form.receiver.trim(),
        timestamp: timestamp.toISOString(),
        location: form.location.trim(),
      })
      const transaction: Transaction = {
        id: response.transaction_id,
        recordId: response.id,
        amount: Number(form.amount),
        type: form.type,
        sender: form.sender.trim(),
        receiver: form.receiver.trim(),
        time: timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp: timestamp.toISOString(),
        location: form.location.trim(),
        score: response.fraud_probability,
        status: response.transaction_status,
        reasons: response.suspicious_indicators,
        explanation: response.explanation,
        analysisTimestamp: response.analysis_timestamp,
      }
      setResult({ score: response.fraud_probability, level: response.risk_level, reasons: response.suspicious_indicators, transaction })
      await onAnalyzed()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not analyze this transaction.')
    } finally {
      setLoading(false)
    }
  }
  return <div className="analysis-layout">
    <section className="panel analysis-form-panel">
      <div className="analysis-title"><div className="analysis-title-icon"><Fingerprint size={19} /></div><div><h2>Transaction details</h2><p>Enter the transaction information to assess its risk.</p></div></div>
      <form className="analysis-form" onSubmit={submit}>
        <div className="form-grid">
          <label className="field"><span>Transaction ID <small>OPTIONAL</small></span><input value={form.id} onChange={(event) => setField('id', event.target.value)} placeholder="e.g. TXN-8492-1150" /></label>
          <label className="field"><span>Transaction amount <b>*</b></span><div className="input-prefix"><span>$</span><input type="number" min="0.01" step="0.01" required value={form.amount} onChange={(event) => setField('amount', event.target.value)} placeholder="0.00" /></div></label>
          <label className="field"><span>Transaction type <b>*</b></span><div className="select-wrap"><select value={form.type} onChange={(event) => setField('type', event.target.value)}><option>Online payment</option><option>Card payment</option><option>Bank transfer</option><option>Wire transfer</option><option>International transfer</option><option>Cash withdrawal</option></select><ChevronDown size={15} /></div></label>
          <label className="field"><span>Transaction time <b>*</b></span><input type="datetime-local" required value={form.time} onChange={(event) => setField('time', event.target.value)} /></label>
          <label className="field"><span>Sender information <b>*</b></span><input required value={form.sender} onChange={(event) => setField('sender', event.target.value)} placeholder="Name or account reference" /></label>
          <label className="field"><span>Receiver information <b>*</b></span><input required value={form.receiver} onChange={(event) => setField('receiver', event.target.value)} placeholder="Name or account reference" /></label>
          <label className="field full-field"><span>Transaction location <b>*</b></span><div className="input-icon"><Globe2 size={16} /><input required value={form.location} onChange={(event) => setField('location', event.target.value)} placeholder="City, country or IP region" /></div></label>
        </div>
        {error && <div className="auth-error analysis-error" role="alert">{error}</div>}
        <div className="form-foot"><span><LockKeyhole size={13} /> Stored securely in your workspace</span><button type="submit" className="button button-primary analyze-button" disabled={loading}>{loading ? <><span className="button-spinner" /> Analyzing transaction…</> : <><Sparkles size={16} /> Analyze transaction</>}</button></div>
      </form>
    </section>
    <section className={`panel analysis-result-panel ${result ? `result-${result.level.toLowerCase()}` : ''}`}>
      {!result && !loading && <div className="result-empty"><div className="result-orb"><div><ShieldCheck size={25} /></div><i /><i /><i /></div><h2>Ready when you are</h2><p>Your transaction assessment will appear here with a risk score and clear explanation.</p><div className="result-privacy"><LockKeyhole size={13} /> Simulated assessment · Not a verified finding</div></div>}
      {loading && <div className="result-loading"><div className="loading-ring"><Sparkles size={21} /></div><h2>Analyzing transaction</h2><p>Evaluating transaction signals…</p><div className="loading-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><small>Running a configurable server-side demo assessment</small></div>}
      {result && <motion.div className="result-content" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <div className="result-header"><span className={`result-status ${result.level.toLowerCase()}`}><i />{result.level} risk</span><button className="icon-button" onClick={() => setResult(null)} aria-label="Clear result"><X size={16} /></button></div>
        <div className="result-score"><strong>{result.score}<small>%</small></strong><span>Fraud probability</span></div>
        <div className="risk-meter"><div className="risk-meter-track"><i className={result.level.toLowerCase()} style={{ width: `${result.score}%` }} /><span style={{ left: `${result.score}%` }} /></div><div className="meter-labels"><span>Low</span><span>Medium</span><span>High</span></div></div>
        <div className="result-transaction"><span>TRANSACTION</span><strong>{result.transaction.id}</strong><b>{currency(result.transaction.amount)}</b></div>
        <div className="result-outcome"><span>SIMULATED TRANSACTION STATUS</span><span className={`status-badge ${statusClass[result.transaction.status]}`}><i />{result.transaction.status}</span></div>
        <div className="result-explanation"><h3><Sparkles size={15} /> Assessment explanation</h3><p>{result.transaction.explanation}</p>{result.reasons.map((reason) => <div className="signal-row" key={reason}><span className={result.level === 'High' ? 'signal-warning' : ''}>{result.level === 'High' ? <ArrowUpRight size={14} /> : <Check size={14} />}</span>{reason}</div>)}</div>
        <div className="result-disclaimer"><ShieldAlert size={14} /> Simulated prediction only. This score is not a verified fraud finding.</div>
      </motion.div>}
    </section>
  </div>
}

function AlertsPage({ alerts, search, setSearch, riskFilter, setRiskFilter, statusFilter, setStatusFilter, dateFilter, setDateFilter, onResolve, onOpenTransaction }: {
  alerts: FraudAlert[]; search: string; setSearch: (value: string) => void; riskFilter: string; setRiskFilter: (value: string) => void; statusFilter: string; setStatusFilter: (value: string) => void; dateFilter: string; setDateFilter: (value: string) => void; onResolve: (id: string, status: FraudAlert['alert_status']) => Promise<void>; onOpenTransaction: (alert: FraudAlert) => Promise<void>
}) {
  const severityClass = (severity: RiskLevel) => severity === 'High' ? 'critical' : severity === 'Medium' ? 'elevated' : 'low'
  return <div className="alerts-wrap">
    <div className="alert-summary-row"><div className="alert-summary"><div className="alert-summary-icon critical-icon"><ShieldAlert size={18} /></div><div><span>High risk</span><strong>{alerts.filter((alert) => alert.severity === 'High').length}</strong></div></div><div className="alert-summary"><div className="alert-summary-icon elevated-icon"><Eye size={18} /></div><div><span>Medium risk</span><strong>{alerts.filter((alert) => alert.severity === 'Medium').length}</strong></div></div><div className="alert-summary"><div className="alert-summary-icon pending-icon"><Clock3 size={18} /></div><div><span>Awaiting review</span><strong>{alerts.filter((alert) => alert.alert_status === 'Needs review').length}</strong></div></div></div>
    <section className="panel alerts-panel"><div className="panel-heading alerts-heading"><div><h2>Active alerts <span className="alert-count">{alerts.length}</span></h2><p>Simulated risk signals · review before taking action</p></div><div className="filter-toolbar"><label className="alert-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search alerts…" /></label><Filter size={15} /><select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}><option>All risk levels</option><option>High</option><option>Medium</option><option>Low</option></select><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All alerts</option><option>Needs review</option><option>Investigating</option><option>Acknowledged</option></select><select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}><option>All dates</option><option>Last 24 hours</option><option>Last 7 days</option></select></div></div>
      <div className="alert-list">{alerts.length ? alerts.map((alert) => <article className="alert-card" key={alert.id}><div className={`alert-severity-icon ${severityClass(alert.severity)}`}><ShieldAlert size={19} /></div><div className="alert-main"><div className="alert-topline"><span className={`severity-badge ${severityClass(alert.severity)}`}>{alert.severity}</span><span className="alert-id">{alert.transactionCode}</span><span className="alert-timestamp"><Clock3 size={12} />{alert.time}</span></div><h3>{alert.alert_title}</h3><p className="alert-description">{alert.alert_description}</p><div className="alert-meta"><span><Globe2 size={13} />{alert.location}</span><span><Wallet size={13} />{currency(alert.amount)}</span></div></div><div className="alert-score"><strong>{alert.score}</strong><span>RISK SCORE</span></div><div className="alert-actions"><button className="button button-quiet small-button" onClick={() => void onOpenTransaction(alert)}>View transaction</button>{alert.alert_status !== 'Acknowledged' ? <>{alert.alert_status === 'Needs review' && <button className="button button-primary small-button" onClick={() => void onResolve(alert.id, 'Investigating')}>Investigate <ArrowUpRight size={13} /></button>}<button className="button button-secondary small-button" onClick={() => void onResolve(alert.id, 'Acknowledged')}><Check size={13} /> Acknowledge</button></> : <span className="alert-state"><i />{alert.alert_status}</span>}</div></article>) : <div className="empty-state"><ShieldCheck size={22} /><strong>No alerts match these filters</strong><span>Try a different risk level or status.</span></div>}</div>
    </section>
    <div className="alert-footnote"><Shield size={14} /> Alerts shown here are simulated examples to demonstrate review workflows.</div>
  </div>
}

function HistoryPage({ transactions, totalCount, page, setPage, search, setSearch, statusFilter, setStatusFilter, riskFilter, setRiskFilter, dateFilter, setDateFilter, sort, setSort, openTransaction, onExport }: {
  transactions: Transaction[]; totalCount: number; page: number; setPage: (value: number) => void; search: string; setSearch: (value: string) => void; statusFilter: string; setStatusFilter: (value: string) => void; riskFilter: string; setRiskFilter: (value: string) => void; dateFilter: string; setDateFilter: (value: string) => void; sort: string; setSort: (value: 'newest' | 'oldest' | 'amount-high' | 'amount-low') => void; openTransaction: (transaction: Transaction) => void; onExport: () => void
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / 10))
  const start = totalCount ? (page - 1) * 10 + 1 : 0
  const end = Math.min(page * 10, totalCount)
  return <section className="panel history-panel"><div className="history-toolbar"><div className="history-search"><Search size={16} /><input id="transaction-search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search ID, sender, receiver or location…" /><kbd>⌘ K</kbd></div><div className="history-filters"><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option>All statuses</option><option>Legitimate</option><option>Suspicious</option><option>Fraudulent</option></select><button className="button button-secondary" onClick={onExport}><Download size={14} /> Export</button></div></div>
    <div className="history-advanced-filters"><label>Risk<select value={riskFilter} onChange={(event) => { setRiskFilter(event.target.value); setPage(1) }}><option>All risk levels</option><option>Low</option><option>Medium</option><option>High</option></select></label><label>Date<select value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setPage(1) }}><option>All dates</option><option>Last 24 hours</option><option>Last 7 days</option><option>Last 30 days</option></select></label><label>Sort<select value={sort} onChange={(event) => { setSort(event.target.value as 'newest' | 'oldest' | 'amount-high' | 'amount-low'); setPage(1) }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount-high">Amount: high to low</option><option value="amount-low">Amount: low to high</option></select></label></div>
    <div className="history-count"><span>Showing <strong>{transactions.length}</strong> transactions</span><span><span className="footer-dot" /> Private workspace data</span></div><TransactionTable transactions={transactions} openTransaction={openTransaction} />
    <div className="table-pagination"><span>Showing {start}–{end} of {totalCount} transactions</span><div><button className="icon-button" disabled={page <= 1} aria-label="Previous page" onClick={() => setPage(Math.max(1, page - 1))}><ChevronLeft size={16} /></button><button className="page-number active" aria-current="page">{page} / {pageCount}</button><button className="icon-button" disabled={page >= pageCount} aria-label="Next page" onClick={() => setPage(Math.min(pageCount, page + 1))}><ChevronRight size={16} /></button></div></div>
  </section>
}

function AnalyticsPage({ analytics, range, setRange, showToast }: { analytics: DashboardAnalytics; range: string; setRange: (value: string) => void; showToast: (message: string) => void }) {
  const totalOutcomes = analytics.legitimate_transactions + analytics.flagged_transactions
  const percent = (count: number) => totalOutcomes ? Math.round((count / totalOutcomes) * 100) : 0
  return <><div className="metric-grid analytics-metrics"><MetricCard title="Analyzed transactions" value={analytics.total_transactions.toLocaleString()} change="" detail="all stored assessments" icon={Activity} tone="violet" /><MetricCard title="Flagged for review" value={analytics.flagged_transactions.toLocaleString()} change="Simulated" detail="predictions, not confirmations" icon={ShieldAlert} tone="amber" inverse pending /><MetricCard title="Fraudulent predictions" value={analytics.fraudulent_transactions.toLocaleString()} change="Not verified" detail="demo predictions only" icon={Fingerprint} tone="cyan" pending /><MetricCard title="Potential loss flagged" value={currency(analytics.potential_loss_flagged)} change="" detail="flagged transaction value" icon={Wallet} tone="green" /></div>
    <section className="panel analytics-chart-panel"><div className="panel-heading"><div><h2>Volume & risk signals</h2><p>Transaction volume compared with flagged activity</p></div><div className="segmented-control">{['24 hours', '7 days', '30 days'].map((option) => <button key={option} className={range === option ? 'selected' : ''} onClick={() => setRange(option)}>{option}</button>)}</div></div>{analytics.trend.length ? <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={analytics.trend} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}><defs><linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8c75ff" stopOpacity={0.28} /><stop offset="95%" stopColor="#8c75ff" stopOpacity={0} /></linearGradient><linearGradient id="flagGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#42d9c0" stopOpacity={0.18} /><stop offset="95%" stopColor="#42d9c0" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#20283a" vertical={false} strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#78839b', fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#78839b', fontSize: 11 }} tickFormatter={(value: number) => value.toLocaleString()} /><Tooltip content={<ChartTooltip />} /><Area type="monotone" dataKey="transactions" name="Transactions" stroke="#8f78ff" strokeWidth={2.4} fill="url(#volumeGradient)" /><Area type="monotone" dataKey="flagged" name="Flagged" stroke="#42d9c0" strokeWidth={2} fill="url(#flagGradient)" /></AreaChart></ResponsiveContainer></div> : <div className="empty-state"><Activity size={20} /><strong>No analytics yet</strong><span>Analyze transactions to build your activity trends.</span></div>}</section>
    <div className="analytics-bottom-grid"><section className="panel breakdown-panel"><div className="panel-heading"><div><h2>Transaction outcomes</h2><p>Stored demo assessments</p></div></div><div className="outcome-row"><span className="outcome-icon legitimate"><ShieldCheck size={16} /></span><span>Legitimate</span><strong>{analytics.legitimate_transactions}</strong><span className="outcome-percent">{percent(analytics.legitimate_transactions)}%</span></div><div className="outcome-row"><span className="outcome-icon suspicious"><Eye size={16} /></span><span>Suspicious</span><strong>{analytics.suspicious_transactions}</strong><span className="outcome-percent">{percent(analytics.suspicious_transactions)}%</span></div><div className="outcome-row"><span className="outcome-icon fraudulent"><ShieldAlert size={16} /></span><span>High risk</span><strong>{analytics.fraudulent_transactions}</strong><span className="outcome-percent">{percent(analytics.fraudulent_transactions)}%</span></div></section><section className="panel insight-panel"><div className="insight-icon"><Sparkles size={18} /></div><h2>Data-backed decisions start here</h2><p>Model accuracy is intentionally left unevaluated. Connect labeled outcomes to calculate real-world performance metrics.</p><button className="button button-secondary" onClick={() => showToast(`${analytics.total_transactions} stored transaction assessments in this period.`)}>View period summary <ArrowUpRight size={14} /></button></section></div>
  </>
}

function SettingsPage({ profile, email, onSave, showToast }: { profile: UserProfile | null; email: string; onSave: (profile: UserProfile) => Promise<void>; showToast: (message: string) => void }) {
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [preferences, setPreferences] = useState(profile?.preferences ?? { critical: true, elevated: true, daily: false, sound: false })
  const [saving, setSaving] = useState(false)
  const change = (key: keyof UserProfile['preferences']) => setPreferences((current) => ({ ...current, [key]: !current[key] }))
  const save = async () => {
    if (saving) return
    if (fullName.trim().length < 2) {
      showToast('Enter a full name of at least two characters.')
      return
    }
    setSaving(true)
    try {
      await onSave({ full_name: fullName.trim(), preferences })
      showToast('Profile and alert preferences saved')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Could not save your settings.')
    } finally {
      setSaving(false)
    }
  }
  const toggleRow = (title: string, description: string, key: keyof UserProfile['preferences']) => <div className="settings-row" key={key}><div><strong>{title}</strong><span>{description}</span></div><button className={`toggle ${preferences[key] ? 'on' : ''}`} role="switch" aria-checked={preferences[key]} aria-label={title} onClick={() => change(key)}><i /></button></div>
  return <div className="settings-layout"><section className="panel settings-panel"><div className="settings-section-head"><div className="settings-section-icon"><Fingerprint size={17} /></div><div><h2>Account profile</h2><p>Update your account name. Email changes are managed through authentication.</p></div></div><label className="field settings-profile-field"><span>Full name</span><input value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} /></label><div className="workspace-detail"><span>Email address</span><strong>{email}</strong></div></section>
  <section className="panel settings-panel"><div className="settings-section-head"><div className="settings-section-icon"><Bell size={17} /></div><div><h2>Alert preferences</h2><p>Choose which demo signals you want to be notified about.</p></div></div>{toggleRow('High risk alerts', 'Get notified when a transaction scores high risk.', 'critical')}{toggleRow('Medium risk alerts', 'Get notified about transactions that need review.', 'elevated')}{toggleRow('Daily activity summary', 'Receive a daily summary of transaction activity.', 'daily')}{toggleRow('Sound notifications', 'Play a sound when a new alert appears.', 'sound')}</section>
  <section className="panel settings-panel"><div className="settings-section-head"><div className="settings-section-icon purple"><Shield size={17} /></div><div><h2>Demo model notes</h2><p>Current risk thresholds and model status.</p></div></div><div className="threshold-row"><div><strong>Elevated risk</strong><span>Transactions above this score are flagged for review.</span></div><div className="threshold-value">35 <small>/ 100</small></div></div><div className="threshold-row"><div><strong>High risk</strong><span>Transactions above this score are marked high risk.</span></div><div className="threshold-value">65 <small>/ 100</small></div></div><div className="settings-demo-note"><Sparkles size={14} /> Thresholds are illustrative; predictions are not verified findings.</div><button className="button button-primary settings-save" disabled={saving || !profile} onClick={() => void save()}>{saving ? <span className="button-spinner" /> : <Check size={15} />} Save settings</button></section>
  <section className="panel settings-panel workspace-settings"><div className="settings-section-head"><div className="settings-section-icon cyan"><Command size={17} /></div><div><h2>Workspace details</h2><p>Your private FraudShield workspace.</p></div></div><div className="workspace-detail"><span>Workspace name</span><strong>Personal workspace</strong></div><div className="workspace-detail"><span>Environment</span><strong><span className="footer-dot" /> Simulation mode</strong></div><div className="workspace-detail"><span>Assessment engine</span><strong>Configurable server-side demo</strong></div><div className="settings-demo-note"><LockKeyhole size={14} /> Accuracy is not evaluated without labeled outcome data.</div></section></div>
}

function TransactionModal({ transaction, onClose }: { transaction: Transaction; onClose: () => void }) {
  const risk: RiskLevel = transaction.score >= 65 ? 'High' : transaction.score >= 35 ? 'Medium' : 'Low'
  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><motion.section className="transaction-modal" initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.2 }} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><span className="eyebrow">TRANSACTION DETAILS</span><h2 id="modal-title">{transaction.id}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close transaction details"><X size={17} /></button></div><div className={`modal-risk ${risk.toLowerCase()}`}><div><span>SIMULATED RISK SCORE</span><strong>{transaction.score}<small> / 100</small></strong></div><span className={`status-badge ${statusClass[transaction.status]}`}><i />{transaction.status}</span></div><div className="modal-details"><Detail label="Amount" value={currency(transaction.amount)} /><Detail label="Transaction type" value={transaction.type} /><Detail label="Sender" value={transaction.sender} /><Detail label="Receiver" value={transaction.receiver} /><Detail label="Location" value={transaction.location} /><Detail label="Time" value={transaction.timestamp ? new Date(transaction.timestamp).toLocaleString() : transaction.time} /></div><section className="modal-analysis"><h3>Analysis explanation</h3><p>{transaction.explanation || 'No explanation was stored for this record.'}</p>{transaction.reasons?.length ? <ul>{transaction.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : <span>No configured demo risk indicators matched.</span>}</section><div className="modal-disclaimer"><ShieldAlert size={15} /><span>This is a demo prediction and is not confirmation of fraud. Scores are illustrative only.</span></div><button className="button button-secondary modal-close-button" onClick={onClose}>Close details</button></motion.section></motion.div>
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="modal-detail"><span>{label}</span><strong>{value}</strong></div>
}

export default App
