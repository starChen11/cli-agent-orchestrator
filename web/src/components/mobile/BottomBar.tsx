import { Bot, Inbox, Plus, Menu } from 'lucide-react'
import type { PrimaryKey, ShellKey } from '../../router'
import { useI18n, type MessageKey } from '../../i18n'

// The phone bottom bar (below the lg breakpoint): the four things a phone user
// does most, in thumb reach. Agents lights for Home and the Sessions list. Each
// target is at least 44x44 px and the bar pads for the home indicator. Desktop
// keeps its tab strip and never shows this.

const ITEMS: { key: PrimaryKey; route: ShellKey; labelKey: MessageKey; shortKey: MessageKey; icon: React.ReactNode }[] = [
  { key: 'overview', route: 'home', labelKey: 'mobile.bottomBar.agents', shortKey: 'mobile.bottomBar.agents', icon: <Bot size={20} aria-hidden="true" /> },
  { key: 'inbox', route: 'inbox', labelKey: 'mobile.bottomBar.inbox', shortKey: 'mobile.bottomBar.inbox', icon: <Inbox size={20} aria-hidden="true" /> },
  { key: 'new', route: 'new', labelKey: 'mobile.bottomBar.newAgent', shortKey: 'mobile.bottomBar.newShort', icon: <Plus size={20} aria-hidden="true" /> },
  { key: 'more', route: 'more', labelKey: 'mobile.bottomBar.more', shortKey: 'mobile.bottomBar.more', icon: <Menu size={20} aria-hidden="true" /> },
]

interface BottomBarProps {
  active: PrimaryKey
  /** True while a save holds the nav lock; every item then refuses. */
  locked: boolean
  onNavigate: (route: ShellKey) => void
}

export function BottomBar({ active, locked, onNavigate }: BottomBarProps) {
  const { t } = useI18n()
  const lockedTitle = t('app.navLockedTitle')
  return (
    <nav
      aria-label={t('mobile.bottomBar.aria')}
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-gray-800 bg-gray-900/95 backdrop-blur-xs pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      <div className="flex">
        {ITEMS.map(item => {
          const current = item.key === active
          return (
            <button
              key={item.key}
              type="button"
              aria-label={t(item.labelKey)}
              aria-current={current ? 'page' : undefined}
              aria-disabled={locked && !current ? true : undefined}
              title={locked && !current ? lockedTitle : undefined}
              onClick={() => { if (!locked) onNavigate(item.route) }}
              className={`flex-1 min-h-14 min-w-11 flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                current
                  ? 'text-emerald-400'
                  : locked
                    ? 'text-gray-600 cursor-not-allowed'
                    : 'text-gray-400 active:text-white'
              }`}
            >
              {item.icon}
              <span aria-hidden="true">{t(item.shortKey)}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
