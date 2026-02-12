'use client'

import { useState, useEffect, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { getScheduleStatus, pauseSchedule, resumeSchedule, getScheduleHistory, updateSchedule } from '@/lib/scheduler'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Loader2 } from 'lucide-react'
import { FiArrowUp, FiArrowDown, FiSettings, FiPlay, FiPause, FiRefreshCw, FiX, FiPlus, FiClock, FiTrendingUp, FiTrendingDown, FiChevronDown, FiChevronUp } from 'react-icons/fi'

const AGENT_ID = '698d9859f5a7bcee1650d8f6'
const SCHEDULE_ID = '698d9864ebe6fd87d1dcc169'

const THEME_VARS = {
  '--background': '35 29% 95%',
  '--foreground': '30 22% 14%',
  '--card': '35 29% 92%',
  '--card-foreground': '30 22% 14%',
  '--popover': '35 29% 90%',
  '--popover-foreground': '30 22% 14%',
  '--primary': '27 61% 26%',
  '--primary-foreground': '35 29% 98%',
  '--secondary': '35 20% 88%',
  '--secondary-foreground': '30 22% 18%',
  '--accent': '43 75% 38%',
  '--accent-foreground': '35 29% 98%',
  '--destructive': '0 84% 60%',
  '--destructive-foreground': '0 0% 98%',
  '--muted': '35 15% 85%',
  '--muted-foreground': '30 20% 45%',
  '--border': '27 61% 26%',
  '--input': '35 15% 75%',
  '--ring': '27 61% 26%',
} as React.CSSProperties

interface PortfolioConfig {
  stocks: string[]
  email: string
  scheduleTime: string
  timezone: string
}

interface StockAnalysis {
  ticker: string
  current_price: string
  change: string
  change_percent: string
  analysis: string
  recommendation: string
}

interface AnalysisResult {
  id: string
  timestamp: string
  portfolio_summary: {
    total_stocks: string
    market_status: string
    overall_sentiment: string
  }
  stock_analyses: StockAnalysis[]
  insights: string
  email_sent: boolean
}

interface ScheduleStatus {
  is_active: boolean
  next_run?: string
  cron_expression: string
  timezone: string
}

interface ScheduleHistoryItem {
  id: string
  timestamp: string
  status: 'success' | 'failed'
  summary?: string
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif tracking-wide">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif tracking-wide">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif tracking-wide">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function cronToHuman(cron: string, timezone: string): string {
  const parts = cron.split(' ')
  if (parts.length < 5) return 'Invalid schedule'
  const minute = parts[0]
  const hour = parts[1]
  const hourNum = parseInt(hour)
  const minuteNum = parseInt(minute)
  const ampm = hourNum >= 12 ? 'PM' : 'AM'
  const displayHour = hourNum === 0 ? 12 : hourNum > 12 ? hourNum - 12 : hourNum
  const tz = timezone.split('/')[1]?.replace('_', ' ') || timezone
  return `Daily at ${displayHour}:${minuteNum.toString().padStart(2, '0')} ${ampm} ${tz}`
}

export default function Home() {
  const [config, setConfig] = useState<PortfolioConfig>({
    stocks: ['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'NVDA'],
    email: '',
    scheduleTime: '07:00',
    timezone: 'America/New_York',
  })
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisResult[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [expandedAnalysis, setExpandedAnalysis] = useState<string | null>(null)
  const [newTicker, setNewTicker] = useState('')
  const [scheduleStatus, setScheduleStatus] = useState<ScheduleStatus | null>(null)
  const [scheduleHistory, setScheduleHistory] = useState<ScheduleHistoryItem[]>([])
  const [showScheduleSection, setShowScheduleSection] = useState(false)
  const [isScheduleLoading, setIsScheduleLoading] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [useSampleData, setUseSampleData] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('portfolioConfig')
    if (saved) {
      setConfig(JSON.parse(saved))
    }
    const savedHistory = localStorage.getItem('analysisHistory')
    if (savedHistory) {
      setAnalysisHistory(JSON.parse(savedHistory))
    }
    fetchScheduleStatus()
  }, [])

  useEffect(() => {
    if (useSampleData) {
      const sampleAnalyses: AnalysisResult[] = [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          portfolio_summary: {
            total_stocks: '5',
            market_status: 'Markets opened strong with tech sector leading gains',
            overall_sentiment: 'Bullish - Portfolio showing positive momentum across major holdings',
          },
          stock_analyses: [
            {
              ticker: 'AAPL',
              current_price: '$182.45',
              change: '+2.34',
              change_percent: '+1.30%',
              analysis: '**Strong Performance**: Apple continues upward momentum following positive earnings. iPhone sales exceeded expectations with 15% YoY growth. Services revenue hit record high at $23.1B.\n\n**Key Metrics**: P/E ratio 29.5, Market cap $2.85T, Volume 52.3M shares.\n\n**Recent News**: New AI features announced for iOS 18, partnership with OpenAI confirmed.',
              recommendation: '**HOLD** - Current valuation fair. Consider adding on dips below $175. Price target $195.',
            },
            {
              ticker: 'GOOGL',
              current_price: '$156.78',
              change: '+3.12',
              change_percent: '+2.03%',
              analysis: '**Cloud Growth**: Google Cloud revenue up 28% YoY, now profitable. AI integration driving search monetization improvements.\n\n**Concerns**: Regulatory scrutiny continues, antitrust hearings ongoing.',
              recommendation: '**BUY** - Undervalued relative to peers. AI leadership position strong. Price target $175.',
            },
            {
              ticker: 'MSFT',
              current_price: '$412.33',
              change: '+5.67',
              change_percent: '+1.39%',
              analysis: '**Azure Dominance**: Cloud services grew 30% QoQ. Copilot adoption exceeding forecasts with 50K+ enterprise customers.\n\n**Financials**: Operating margin improved to 44%, free cash flow $21.5B.',
              recommendation: '**STRONG BUY** - Market leader in enterprise AI. Dividend yield 0.8%. Price target $450.',
            },
            {
              ticker: 'TSLA',
              current_price: '$198.22',
              change: '-1.45',
              change_percent: '-0.73%',
              analysis: '**Production Concerns**: Q1 deliveries missed estimates at 386K units. Cybertruck ramp slower than expected.\n\n**Positives**: Energy storage business up 140% YoY, Full Self-Driving v12 showing improvements.',
              recommendation: '**HOLD** - Wait for delivery data improvement. Entry point if drops below $180.',
            },
            {
              ticker: 'NVDA',
              current_price: '$722.48',
              change: '+12.34',
              change_percent: '+1.74%',
              analysis: '**AI Chip Demand**: Data center revenue up 217% YoY. H100 GPU backlog extends into 2025. Blackwell architecture pre-orders strong.\n\n**Risk Factors**: High valuation (P/E 65), potential export restrictions to China.',
              recommendation: '**BUY** - AI infrastructure buildout multi-year trend. Consider taking profits above $750.',
            },
          ],
          insights: '## Market Overview\n\nTech sector rallied 1.8% as Fed minutes showed dovish tone. Interest rate cuts expected Q3 2024.\n\n## Portfolio Positioning\n\n**Strength**: Heavy tech exposure well-positioned for AI adoption cycle. Combined portfolio up 1.42% today.\n\n**Risk Management**: Consider diversification into defensive sectors (healthcare, utilities) given elevated tech valuations.\n\n## Action Items\n\n- Monitor TSLA delivery numbers next week\n- Consider trimming NVDA position above $750 to lock gains\n- Add GOOGL on weakness given undervaluation\n- Set stop-loss on AAPL at $175\n\n## Economic Calendar\n\n- **Tomorrow**: CPI inflation data (8:30 AM EST)\n- **Friday**: Retail sales report, consumer sentiment index',
          email_sent: true,
        },
        {
          id: '2',
          timestamp: new Date(Date.now() - 86400000).toISOString(),
          portfolio_summary: {
            total_stocks: '5',
            market_status: 'Mixed trading with volatility in tech sector',
            overall_sentiment: 'Neutral - Consolidation phase after recent rally',
          },
          stock_analyses: [
            {
              ticker: 'AAPL',
              current_price: '$180.11',
              change: '-1.23',
              change_percent: '-0.68%',
              analysis: 'Profit-taking after strong run. Support holding at $178 level.',
              recommendation: '**HOLD** - No action needed at current levels.',
            },
          ],
          insights: '## Yesterday\'s Summary\n\nMarkets pulled back slightly after 3-day rally. Volume lighter than average indicating lack of conviction.',
          email_sent: true,
        },
      ]
      setAnalysisHistory(sampleAnalyses)
      setScheduleStatus({
        is_active: true,
        next_run: new Date(Date.now() + 3600000 * 12).toISOString(),
        cron_expression: '0 7 * * *',
        timezone: 'America/New_York',
      })
      setScheduleHistory([
        { id: '1', timestamp: new Date().toISOString(), status: 'success', summary: 'Analysis completed, email sent' },
        { id: '2', timestamp: new Date(Date.now() - 86400000).toISOString(), status: 'success', summary: 'Analysis completed, email sent' },
        { id: '3', timestamp: new Date(Date.now() - 172800000).toISOString(), status: 'success', summary: 'Analysis completed, email sent' },
      ])
    } else {
      const savedHistory = localStorage.getItem('analysisHistory')
      if (savedHistory) {
        setAnalysisHistory(JSON.parse(savedHistory))
      } else {
        setAnalysisHistory([])
      }
      fetchScheduleStatus()
    }
  }, [useSampleData])

  async function fetchScheduleStatus() {
    try {
      const status = await getScheduleStatus(SCHEDULE_ID)
      setScheduleStatus(status)
      const history = await getScheduleHistory(SCHEDULE_ID)
      setScheduleHistory(history || [])
    } catch (error) {
      console.error('Failed to fetch schedule status:', error)
    }
  }

  async function runAnalysis() {
    if (!config.email) {
      setStatusMessage('Please configure your email address in settings first.')
      return
    }
    if (config.stocks.length === 0) {
      setStatusMessage('Please add at least one stock ticker to your portfolio.')
      return
    }

    setIsAnalyzing(true)
    setStatusMessage('Running portfolio analysis...')

    try {
      const message = `Analyze the following stocks: ${config.stocks.join(', ')}.
Send the analysis email to: ${config.email}.

For each stock, provide:
- Current price and daily change
- Key metrics (P/E ratio, market cap, volume)
- Recent news and trends
- Risk factors and opportunities

Format the email as a professional morning briefing with clear sections and actionable recommendations.`

      const result = await callAIAgent(message, AGENT_ID)

      if (result.success) {
        const responseData = result?.response?.result
        const newAnalysis: AnalysisResult = {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          portfolio_summary: responseData?.portfolio_summary || {
            total_stocks: config.stocks.length.toString(),
            market_status: 'Analysis completed',
            overall_sentiment: 'See details below',
          },
          stock_analyses: Array.isArray(responseData?.stock_analyses)
            ? responseData.stock_analyses
            : [],
          insights: responseData?.insights || '',
          email_sent: responseData?.email_sent || false,
        }

        const updatedHistory = [newAnalysis, ...analysisHistory]
        setAnalysisHistory(updatedHistory)
        localStorage.setItem('analysisHistory', JSON.stringify(updatedHistory))
        setStatusMessage('Analysis completed successfully!')
        setTimeout(() => setStatusMessage(''), 5000)
      } else {
        setStatusMessage(`Analysis failed: ${result.error || 'Unknown error'}`)
      }
    } catch (error) {
      setStatusMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsAnalyzing(false)
    }
  }

  async function handlePauseSchedule() {
    setIsScheduleLoading(true)
    try {
      await pauseSchedule(SCHEDULE_ID)
      setStatusMessage('Schedule paused successfully')
      await fetchScheduleStatus()
    } catch (error) {
      setStatusMessage(`Failed to pause schedule: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsScheduleLoading(false)
      setTimeout(() => setStatusMessage(''), 5000)
    }
  }

  async function handleResumeSchedule() {
    setIsScheduleLoading(true)
    try {
      await resumeSchedule(SCHEDULE_ID)
      setStatusMessage('Schedule resumed successfully')
      await fetchScheduleStatus()
    } catch (error) {
      setStatusMessage(`Failed to resume schedule: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsScheduleLoading(false)
      setTimeout(() => setStatusMessage(''), 5000)
    }
  }

  async function handleUpdateSchedule() {
    setIsScheduleLoading(true)
    try {
      const [hours, minutes] = config.scheduleTime.split(':')
      const cronExpression = `${minutes} ${hours} * * *`

      await updateSchedule(SCHEDULE_ID, {
        cron_expression: cronExpression,
        timezone: config.timezone,
      })
      setStatusMessage('Schedule updated successfully')
      await fetchScheduleStatus()
    } catch (error) {
      setStatusMessage(`Failed to update schedule: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsScheduleLoading(false)
      setTimeout(() => setStatusMessage(''), 5000)
    }
  }

  function saveConfig() {
    localStorage.setItem('portfolioConfig', JSON.stringify(config))
    setShowSettings(false)
    setStatusMessage('Settings saved successfully!')
    setTimeout(() => setStatusMessage(''), 3000)
  }

  function addStock() {
    const ticker = newTicker.toUpperCase().trim()
    if (!ticker) return
    if (!/^[A-Z]{1,5}$/.test(ticker)) {
      setStatusMessage('Invalid ticker format. Use 1-5 uppercase letters.')
      setTimeout(() => setStatusMessage(''), 3000)
      return
    }
    if (config.stocks.includes(ticker)) {
      setStatusMessage('Ticker already in portfolio.')
      setTimeout(() => setStatusMessage(''), 3000)
      return
    }
    setConfig({ ...config, stocks: [...config.stocks, ticker] })
    setNewTicker('')
  }

  function removeStock(ticker: string) {
    setConfig({ ...config, stocks: config.stocks.filter((s) => s !== ticker) })
  }

  const latestAnalysis = analysisHistory[0]
  const timeUntilNextRun = scheduleStatus?.next_run
    ? Math.max(0, new Date(scheduleStatus.next_run).getTime() - Date.now())
    : 0
  const hoursUntilNext = Math.floor(timeUntilNextRun / (1000 * 60 * 60))
  const minutesUntilNext = Math.floor((timeUntilNextRun % (1000 * 60 * 60)) / (1000 * 60))

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background font-sans">
      <div className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Header */}
        <header className="flex items-center justify-between border-b-2 border-border pb-6">
          <div>
            <h1 className="text-3xl font-bold font-serif tracking-wide text-foreground">
              Stock Portfolio Analyzer
            </h1>
            <p className="text-muted-foreground mt-1 leading-relaxed">
              AI-powered daily portfolio analysis and market insights
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-card px-4 py-2 rounded-lg border-2 border-border">
              <Label htmlFor="sample-toggle" className="text-sm font-medium cursor-pointer">
                Sample Data
              </Label>
              <button
                id="sample-toggle"
                onClick={() => setUseSampleData(!useSampleData)}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  useSampleData ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
                    useSampleData ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <Button
              onClick={() => setShowSettings(!showSettings)}
              variant="outline"
              className="border-2 border-border"
            >
              <FiSettings className="mr-2" />
              Settings
            </Button>
          </div>
        </header>

        {/* Status Message */}
        {statusMessage && (
          <Card className="p-4 bg-accent/10 border-2 border-accent">
            <p className="text-sm text-accent-foreground">{statusMessage}</p>
          </Card>
        )}

        {/* Settings Modal */}
        {showSettings && (
          <Card className="p-8 border-2 border-border bg-card">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold font-serif tracking-wide">Portfolio Settings</h2>
              <Button onClick={() => setShowSettings(false)} variant="ghost" size="sm">
                <FiX />
              </Button>
            </div>

            <div className="space-y-6">
              <div>
                <Label htmlFor="email" className="font-serif tracking-wide">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={config.email}
                  onChange={(e) => setConfig({ ...config, email: e.target.value })}
                  placeholder="your@email.com"
                  className="mt-2 border-2"
                />
              </div>

              <div>
                <Label className="font-serif tracking-wide">Stock Tickers</Label>
                <div className="flex gap-2 mt-2">
                  <Input
                    value={newTicker}
                    onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
                    onKeyPress={(e) => e.key === 'Enter' && addStock()}
                    placeholder="AAPL"
                    maxLength={5}
                    className="border-2"
                  />
                  <Button onClick={addStock} className="bg-primary text-primary-foreground">
                    <FiPlus />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {config.stocks.map((ticker) => (
                    <Badge
                      key={ticker}
                      className="px-3 py-1 bg-secondary text-secondary-foreground text-sm flex items-center gap-2"
                    >
                      {ticker}
                      <button onClick={() => removeStock(ticker)} className="hover:text-destructive">
                        <FiX size={14} />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="scheduleTime" className="font-serif tracking-wide">
                    Schedule Time
                  </Label>
                  <Input
                    id="scheduleTime"
                    type="time"
                    value={config.scheduleTime}
                    onChange={(e) => setConfig({ ...config, scheduleTime: e.target.value })}
                    className="mt-2 border-2"
                  />
                </div>
                <div>
                  <Label htmlFor="timezone" className="font-serif tracking-wide">
                    Timezone
                  </Label>
                  <select
                    id="timezone"
                    value={config.timezone}
                    onChange={(e) => setConfig({ ...config, timezone: e.target.value })}
                    className="w-full mt-2 px-3 py-2 border-2 border-input bg-background rounded-md"
                  >
                    <option value="America/New_York">Eastern (EST/EDT)</option>
                    <option value="America/Chicago">Central (CST/CDT)</option>
                    <option value="America/Denver">Mountain (MST/MDT)</option>
                    <option value="America/Los_Angeles">Pacific (PST/PDT)</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button onClick={saveConfig} className="flex-1 bg-primary text-primary-foreground">
                  Save Settings
                </Button>
                <Button onClick={() => setShowSettings(false)} variant="outline" className="flex-1 border-2">
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Hero - Portfolio Summary */}
        <Card className="p-8 border-2 border-border bg-card">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif">Portfolio Value</p>
              <p className="text-3xl font-bold font-serif mt-2">
                {latestAnalysis ? `${latestAnalysis.portfolio_summary?.total_stocks || '0'} Stocks` : 'Configure stocks to begin'}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif">Market Status</p>
              <p className="text-lg mt-2 leading-relaxed">
                {latestAnalysis?.portfolio_summary?.market_status || 'No data available'}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif">Last Analysis</p>
              <p className="text-lg mt-2 leading-relaxed">
                {latestAnalysis
                  ? new Date(latestAnalysis.timestamp).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : 'Never'}
              </p>
            </div>
          </div>
          {latestAnalysis?.portfolio_summary?.overall_sentiment && (
            <div className="mt-6 pt-6 border-t-2 border-border">
              <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif mb-2">
                Overall Sentiment
              </p>
              <p className="text-base leading-relaxed">{latestAnalysis.portfolio_summary.overall_sentiment}</p>
            </div>
          )}
        </Card>

        {/* Quick Actions */}
        <div className="flex gap-4">
          <Button
            onClick={runAnalysis}
            disabled={isAnalyzing}
            className="flex-1 bg-primary text-primary-foreground py-6 text-lg font-serif tracking-wide"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="mr-2 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <FiRefreshCw className="mr-2" />
                Run Analysis Now
              </>
            )}
          </Button>
          <Button
            onClick={() => setShowSettings(true)}
            variant="outline"
            className="px-8 py-6 border-2 border-border text-lg font-serif tracking-wide"
          >
            <FiSettings className="mr-2" />
            Manage Portfolio
          </Button>
        </div>

        {/* Two Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Stock Ticker Grid */}
          <div>
            <h2 className="text-2xl font-bold font-serif tracking-wide mb-4">Your Stocks</h2>
            <div className="grid grid-cols-1 gap-4">
              {config.stocks.map((ticker) => {
                const stockData = latestAnalysis?.stock_analyses?.find((s) => s.ticker === ticker)
                const changePercent = parseFloat(stockData?.change_percent?.replace(/[^0-9.-]/g, '') || '0')
                const isPositive = changePercent >= 0

                return (
                  <Card key={ticker} className="p-6 border-2 border-border bg-card hover:shadow-lg transition-shadow">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-2xl font-bold font-serif tracking-wide">{ticker}</h3>
                        <p className="text-xl mt-1">{stockData?.current_price || '—'}</p>
                      </div>
                      <div className="text-right">
                        {stockData && (
                          <div className={`flex items-center gap-1 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                            {isPositive ? <FiTrendingUp size={20} /> : <FiTrendingDown size={20} />}
                            <span className="font-semibold">{stockData.change_percent}</span>
                          </div>
                        )}
                        {stockData && (
                          <p className={`text-sm mt-1 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                            {stockData.change}
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                )
              })}
              {config.stocks.length === 0 && (
                <Card className="p-8 border-2 border-dashed border-muted text-center">
                  <p className="text-muted-foreground leading-relaxed">
                    No stocks configured. Click "Manage Portfolio" to add stocks.
                  </p>
                </Card>
              )}
            </div>
          </div>

          {/* Right: Analysis History */}
          <div>
            <h2 className="text-2xl font-bold font-serif tracking-wide mb-4">Analysis History</h2>
            <ScrollArea className="h-[500px]">
              <div className="space-y-4 pr-4">
                {Array.isArray(analysisHistory) && analysisHistory.length > 0 ? (
                  analysisHistory.map((analysis) => (
                    <Card key={analysis.id} className="p-6 border-2 border-border bg-card">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="font-semibold font-serif tracking-wide">
                            {new Date(analysis.timestamp).toLocaleDateString('en-US', {
                              month: 'long',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                          <p className="text-sm text-muted-foreground mt-1">
                            {new Date(analysis.timestamp).toLocaleTimeString('en-US', {
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                        <Badge className="bg-accent text-accent-foreground">
                          {analysis.email_sent ? 'Email Sent' : 'Email Pending'}
                        </Badge>
                      </div>
                      <p className="text-sm leading-relaxed line-clamp-2 mb-3">
                        {analysis.insights?.slice(0, 100) || 'Analysis completed'}...
                      </p>
                      <Button
                        onClick={() => setExpandedAnalysis(expandedAnalysis === analysis.id ? null : analysis.id)}
                        variant="outline"
                        size="sm"
                        className="border-2"
                      >
                        {expandedAnalysis === analysis.id ? (
                          <>
                            <FiChevronUp className="mr-1" /> Hide Details
                          </>
                        ) : (
                          <>
                            <FiChevronDown className="mr-1" /> View Full Report
                          </>
                        )}
                      </Button>

                      {expandedAnalysis === analysis.id && (
                        <div className="mt-6 pt-6 border-t-2 border-border space-y-6">
                          <div>
                            <h4 className="font-semibold font-serif tracking-wide text-lg mb-3">
                              Stock Analyses
                            </h4>
                            <div className="space-y-4">
                              {Array.isArray(analysis.stock_analyses) &&
                                analysis.stock_analyses.map((stock) => (
                                  <Card key={stock.ticker} className="p-4 bg-background/50">
                                    <div className="flex items-start justify-between mb-3">
                                      <div>
                                        <h5 className="font-bold text-lg font-serif tracking-wide">
                                          {stock.ticker}
                                        </h5>
                                        <p className="text-sm text-muted-foreground mt-1">
                                          {stock.current_price} ({stock.change_percent})
                                        </p>
                                      </div>
                                    </div>
                                    {stock.analysis && (
                                      <div className="mb-3">{renderMarkdown(stock.analysis)}</div>
                                    )}
                                    {stock.recommendation && (
                                      <div className="mt-3 pt-3 border-t border-border">
                                        {renderMarkdown(stock.recommendation)}
                                      </div>
                                    )}
                                  </Card>
                                ))}
                            </div>
                          </div>

                          {analysis.insights && (
                            <div>
                              <h4 className="font-semibold font-serif tracking-wide text-lg mb-3">
                                Market Insights
                              </h4>
                              <Card className="p-4 bg-background/50">{renderMarkdown(analysis.insights)}</Card>
                            </div>
                          )}
                        </div>
                      )}
                    </Card>
                  ))
                ) : (
                  <Card className="p-8 border-2 border-dashed border-muted text-center">
                    <FiClock size={48} className="mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground leading-relaxed">
                      No analyses yet. Run your first analysis to get started!
                    </p>
                  </Card>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Schedule Management Section */}
        <Card className="border-2 border-border bg-card">
          <button
            onClick={() => setShowScheduleSection(!showScheduleSection)}
            className="w-full p-6 flex items-center justify-between hover:bg-muted/20 transition-colors"
          >
            <h2 className="text-2xl font-bold font-serif tracking-wide">Schedule Management</h2>
            {showScheduleSection ? <FiChevronUp size={24} /> : <FiChevronDown size={24} />}
          </button>

          {showScheduleSection && (
            <div className="p-6 pt-0 space-y-6">
              {/* Schedule Status */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif mb-2">
                    Status
                  </p>
                  <Badge
                    className={`${
                      scheduleStatus?.is_active ? 'bg-green-600 text-white' : 'bg-muted text-muted-foreground'
                    } px-3 py-1`}
                  >
                    {scheduleStatus?.is_active ? 'Active' : 'Paused'}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif mb-2">
                    Schedule
                  </p>
                  <p className="text-base leading-relaxed">
                    {scheduleStatus ? cronToHuman(scheduleStatus.cron_expression, scheduleStatus.timezone) : 'Loading...'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground uppercase tracking-wide font-serif mb-2">
                    Next Run
                  </p>
                  <p className="text-base leading-relaxed">
                    {scheduleStatus?.is_active && timeUntilNextRun > 0
                      ? `In ${hoursUntilNext}h ${minutesUntilNext}m`
                      : 'Not scheduled'}
                  </p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex gap-3">
                {scheduleStatus?.is_active ? (
                  <Button
                    onClick={handlePauseSchedule}
                    disabled={isScheduleLoading}
                    variant="outline"
                    className="border-2"
                  >
                    {isScheduleLoading ? <Loader2 className="mr-2 animate-spin" /> : <FiPause className="mr-2" />}
                    Pause Schedule
                  </Button>
                ) : (
                  <Button
                    onClick={handleResumeSchedule}
                    disabled={isScheduleLoading}
                    className="bg-primary text-primary-foreground"
                  >
                    {isScheduleLoading ? <Loader2 className="mr-2 animate-spin" /> : <FiPlay className="mr-2" />}
                    Resume Schedule
                  </Button>
                )}
                <Button onClick={runAnalysis} disabled={isAnalyzing} variant="outline" className="border-2">
                  {isAnalyzing ? <Loader2 className="mr-2 animate-spin" /> : <FiRefreshCw className="mr-2" />}
                  Run Now
                </Button>
                <Button onClick={handleUpdateSchedule} disabled={isScheduleLoading} variant="outline" className="border-2">
                  {isScheduleLoading ? <Loader2 className="mr-2 animate-spin" /> : <FiClock className="mr-2" />}
                  Update Schedule
                </Button>
              </div>

              {/* Recent Runs */}
              <div>
                <h3 className="font-semibold font-serif tracking-wide text-lg mb-3">Recent Runs</h3>
                <div className="space-y-2">
                  {Array.isArray(scheduleHistory) && scheduleHistory.length > 0 ? (
                    scheduleHistory.slice(0, 5).map((run) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between p-4 bg-background/50 rounded-lg border border-border"
                      >
                        <div>
                          <p className="font-medium">
                            {new Date(run.timestamp).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </p>
                          {run.summary && <p className="text-sm text-muted-foreground mt-1">{run.summary}</p>}
                        </div>
                        <Badge
                          className={`${
                            run.status === 'success'
                              ? 'bg-green-600 text-white'
                              : 'bg-destructive text-destructive-foreground'
                          }`}
                        >
                          {run.status}
                        </Badge>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground text-center py-4">No execution history available</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Agent Status */}
        <Card className="p-6 border-2 border-border bg-card">
          <h3 className="text-lg font-semibold font-serif tracking-wide mb-3">Agent Information</h3>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Stock Analysis Agent</p>
              <p className="text-sm text-muted-foreground mt-1">
                Researches stock prices, market trends, and sends daily briefings
              </p>
            </div>
            <Badge className={`${isAnalyzing ? 'bg-accent text-accent-foreground animate-pulse' : 'bg-muted text-muted-foreground'}`}>
              {isAnalyzing ? 'Active' : 'Idle'}
            </Badge>
          </div>
        </Card>
      </div>
    </div>
  )
}
