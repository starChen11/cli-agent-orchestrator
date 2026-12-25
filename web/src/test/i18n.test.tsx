import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup, act } from '@testing-library/react'
import App from '../App'
import { StatusBadge } from '../components/StatusBadge'
import { SettingsPanel } from '../components/SettingsPanel'
import { WorkflowLibrary } from '../components/workflow/WorkflowLibrary'
import { StepOutput } from '../components/workflow/StepOutput'
import { FailureDetail } from '../components/workflow/FailureDetail'
import { WorkflowTimeline } from '../components/workflow/WorkflowTimeline'
import {
  STORAGE_KEY,
  enMessages,
  zhCNMessages,
  resolveInitialLocale,
  useI18nStore,
} from '../i18n'

const okJson = (data: unknown) => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  json: () => Promise.resolve(data),
  text: () => Promise.resolve(JSON.stringify(data)),
})

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{(\w+)\}/g) ?? []
  return [...new Set(matches)].sort()
}

const INTENTIONALLY_EMPTY_ZH = new Set<string>(['memoryGraph.privateHintBefore'])

describe('i18n catalogs', () => {
  it('has 100% key parity, non-empty values, and matching placeholders between en and zh-CN', () => {
    const enKeys = Object.keys(enMessages).sort()
    const zhKeys = Object.keys(zhCNMessages).sort()
    expect(zhKeys).toEqual(enKeys)

    const emptyEn: string[] = []
    const emptyZh: string[] = []
    const placeholderMismatches: string[] = []

    for (const key of enKeys as (keyof typeof enMessages)[]) {
      const enVal = enMessages[key]
      const zhVal = zhCNMessages[key]
      if (!enVal || enVal.trim() === '') emptyEn.push(key)
      if (!INTENTIONALLY_EMPTY_ZH.has(key) && (!zhVal || zhVal.trim() === '')) emptyZh.push(key)
      const enPh = extractPlaceholders(enVal)
      const zhPh = extractPlaceholders(zhVal)
      if (enPh.join(',') !== zhPh.join(',')) {
        placeholderMismatches.push(`${key}: en=[${enPh.join(',')}] zh=[${zhPh.join(',')}]`)
      }
    }

    expect(emptyEn).toEqual([])
    expect(emptyZh).toEqual([])
    expect(placeholderMismatches).toEqual([])
  })
})

describe('resolveInitialLocale', () => {
  const originalLanguages = Object.getOwnPropertyDescriptor(window.navigator, 'languages')
  const originalLanguage = Object.getOwnPropertyDescriptor(window.navigator, 'language')

  const stubNavigator = (languages: string[], language: string) => {
    Object.defineProperty(window.navigator, 'languages', { configurable: true, value: languages })
    Object.defineProperty(window.navigator, 'language', { configurable: true, value: language })
  }

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    if (originalLanguages) Object.defineProperty(window.navigator, 'languages', originalLanguages)
    if (originalLanguage) Object.defineProperty(window.navigator, 'language', originalLanguage)
  })

  it('prefers localStorage override over navigator language', () => {
    stubNavigator(['zh-CN'], 'zh-CN')
    localStorage.setItem(STORAGE_KEY, 'en')
    expect(resolveInitialLocale()).toBe('en')

    stubNavigator(['en-US'], 'en-US')
    localStorage.setItem(STORAGE_KEY, 'zh-CN')
    expect(resolveInitialLocale()).toBe('zh-CN')
  })

  it('maps zh-CN, zh-TW, and zh to zh-CN and en-US to en', () => {
    stubNavigator(['zh-CN'], 'zh-CN')
    expect(resolveInitialLocale()).toBe('zh-CN')

    stubNavigator(['zh-TW'], 'zh-TW')
    expect(resolveInitialLocale()).toBe('zh-CN')

    stubNavigator(['zh'], 'zh')
    expect(resolveInitialLocale()).toBe('zh-CN')

    stubNavigator(['en-US'], 'en-US')
    expect(resolveInitialLocale()).toBe('en')
  })

  it('ignores invalid localStorage values and falls back to navigator language', () => {
    stubNavigator(['zh-CN'], 'zh-CN')
    localStorage.setItem(STORAGE_KEY, 'fr-FR')
    expect(resolveInitialLocale()).toBe('zh-CN')
  })
})

describe('i18n live UI switching', () => {
  beforeEach(() => {
    localStorage.clear()
    useI18nStore.getState().setLocale('en')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/health')) {
          return okJson({ status: 'ok', terminal_backend: 'tmux', version: '2.6.0', components: { cao: 'ok' } })
        }
        if (url.includes('/memory/status')) return okJson({ enabled: false })
        if (url.includes('/settings/agent-dirs')) {
          return okJson({ agent_dirs: {}, extra_dirs: [], disabled_dirs: [] })
        }
        return okJson([])
      }),
    )
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('toggles language from App header toggle and updates nav tabs, lang attr, and localStorage', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByTestId('locale-toggle')).toBeInTheDocument())
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('tab', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Workflows' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('locale-toggle'))
    expect(useI18nStore.getState().locale).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('zh-CN')
    expect(screen.getByRole('tab', { name: '首页' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '工作流' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('locale-toggle'))
    expect(useI18nStore.getState().locale).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('en')
    expect(screen.getByRole('tab', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Workflows' })).toBeInTheDocument()
  })

  it('switches language from SettingsPanel language card', async () => {
    render(<SettingsPanel />)
    await screen.findByTestId('profile-count')
    const card = screen.getByTestId('language-settings-card')
    fireEvent.click(within(card).getByTestId('language-option-zh-CN'))
    expect(useI18nStore.getState().locale).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('zh-CN')

    fireEvent.click(within(card).getByTestId('language-option-en'))
    expect(useI18nStore.getState().locale).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('en')
  })

  it('renders StatusBadge labels in zh-CN and en', () => {
    const cases: Array<[string | null, string, string]> = [
      ['IDLE', 'Idle', '空闲'],
      ['PROCESSING', 'Processing', '处理中'],
      ['COMPLETED', 'Completed', '已完成'],
      ['WAITING_USER_ANSWER', 'Awaiting Input', '等待输入'],
      ['ERROR', 'Error', '错误'],
      ['STOPPED', 'Stopped', '已停止'],
      ['UNKNOWN_CUSTOM', 'Unknown', '未知'],
    ]

    act(() => useI18nStore.getState().setLocale('en'))
    const { rerender } = render(<StatusBadge status="IDLE" />)
    for (const [status, enLabel] of cases) {
      rerender(<StatusBadge status={status} />)
      expect(screen.getByText(enLabel)).toBeInTheDocument()
    }

    act(() => useI18nStore.getState().setLocale('zh-CN'))
    for (const [status, _enLabel, zhLabel] of cases) {
      rerender(<StatusBadge status={status} />)
      expect(screen.getByText(zhLabel)).toBeInTheDocument()
    }
  })

  it('renders workflow components in zh-CN', () => {
    useI18nStore.getState().setLocale('zh-CN')

    const { unmount: unmountLib } = render(
      <WorkflowLibrary
        defs={[]}
        runs={[]}
        loading={false}
        error={null}
        selected={null}
        onSelect={vi.fn()}
        onNew={vi.fn()}
      />,
    )
    expect(screen.getByLabelText('工作流库')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新建工作流' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('搜索工作流')).toBeInTheDocument()
    expect(screen.getByTestId('library-empty')).toHaveTextContent('暂无已保存的工作流')
    unmountLib()

    const { unmount: unmountOut } = render(<StepOutput step={null} state="pending" runEnded={false} />)
    expect(screen.getByTestId('step-output')).toHaveTextContent('此步骤尚未开始。')
    unmountOut()

    const { unmount: unmountFail } = render(
      <FailureDetail
        run={{
          run_id: 'run-1',
          workflow_name: 'demo',
          state: 'failed',
          tier: 'yaml',
          started_at: '2026-12-25T00:00:00Z',
          finished_at: '2026-12-25T00:01:00Z',
          current_step_id: 'build',
          steps: [
            { id: 'build', state: 'failed', attempts: 2, error_kind: 'timeout', terminal_id: 'term-1' },
          ],
        }}
      />,
    )
    expect(screen.getByLabelText('失败详情')).toBeInTheDocument()
    expect(screen.getByText('运行失败')).toBeInTheDocument()
    expect(screen.getByText('最后步骤')).toBeInTheDocument()
    expect(screen.getByText('错误类型')).toBeInTheDocument()
    unmountFail()

    render(
      <WorkflowTimeline
        events={[]}
        gaps={[]}
        selectedIndex={0}
        onSelectIndex={vi.fn()}
      />,
    )
    expect(screen.getByTestId('timeline-empty')).toHaveTextContent('此运行暂无已记录的事件。')
  })
})
