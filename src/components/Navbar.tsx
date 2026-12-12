import {
  ClipboardList,
  Compass,
  LayoutDashboard,
  LogOut,
  Ticket,
  User,
} from 'lucide-react';
import type { AppTab, UserSession } from '../types/wasdo';
import { isPlatformAdminEmail } from '../lib/payments';

interface NavbarProps {
  user: UserSession;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onLogout: () => void;
  passesCount: number;
  isOnboardingLocked?: boolean;
}

export function Navbar({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  passesCount,
  isOnboardingLocked = false,
}: NavbarProps) {
  const isOwner = user.role === 'owner';
  const isPlatformAdmin = isPlatformAdminEmail(user.email);

  return (
    <>
      {/* Top Bar: 3-zone contract on desktop, compact 52px bar on mobile */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[52px] md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => {
              if (!isOnboardingLocked) {
                onSelectTab(isOwner ? 'partner' : 'explore');
              }
            }}
            className="text-lg md:text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Wasdo
          </button>

          {/* Zone 2: Clean single-line text nav links (desktop) */}
          {!isOnboardingLocked && (
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectTab('partner')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'partner'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    Admin Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('explore')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'explore'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    Gamer Feed
                  </button>
                  {isPlatformAdmin && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('platform')}
                      className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                        activeTab === 'platform'
                          ? 'text-[#111827] border-[#111827]'
                          : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                      }`}
                    >
                      Weekly Ledger
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectTab('profile')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'profile'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    Profile
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectTab('explore')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'explore'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    Explore Cafes
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('passes')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'passes'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    My Passes{passesCount > 0 ? ` (${passesCount})` : ''}
                  </button>
                  {isPlatformAdmin && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('platform')}
                      className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                        activeTab === 'platform'
                          ? 'text-[#111827] border-[#111827]'
                          : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                      }`}
                    >
                      Weekly Ledger
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectTab('profile')}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      activeTab === 'profile'
                        ? 'text-[#111827] border-[#111827]'
                        : 'text-[#6B7280] border-transparent hover:text-[#111827]'
                    }`}
                  >
                    Profile
                  </button>
                </>
              )}
            </nav>
          )}

          {/* Zone 3: Single primary action (Logout) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-medium text-[#111827] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg hover:border-[#111827] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (thumb-zone ergonomic, hidden during mandatory onboarding) */}
      {!isOnboardingLocked && (
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] pb-safe"
        >
          <div
            className={`grid ${
              isPlatformAdmin ? 'grid-cols-4' : 'grid-cols-3'
            } h-15 items-center max-w-md mx-auto`}
          >
            {isOwner ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectTab('partner')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'partner' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <LayoutDashboard
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'partner' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Admin
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectTab('explore')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'explore' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <Compass
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'explore' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Feed
                  </span>
                </button>

                {isPlatformAdmin && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('platform')}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeTab === 'platform' ? 'text-[#111827]' : 'text-[#6B7280]'
                    }`}
                  >
                    <ClipboardList
                      className="w-5 h-5"
                      strokeWidth={activeTab === 'platform' ? 2.25 : 1.75}
                    />
                    <span className="text-[11px] font-medium tracking-tight leading-none">
                      Ledger
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectTab('profile')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'profile' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <User
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'profile' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Profile
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onSelectTab('explore')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'explore' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <Compass
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'explore' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Explore
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectTab('passes')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'passes' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <Ticket
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'passes' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Passes{passesCount > 0 ? ` (${passesCount})` : ''}
                  </span>
                </button>

                {isPlatformAdmin && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('platform')}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeTab === 'platform' ? 'text-[#111827]' : 'text-[#6B7280]'
                    }`}
                  >
                    <ClipboardList
                      className="w-5 h-5"
                      strokeWidth={activeTab === 'platform' ? 2.25 : 1.75}
                    />
                    <span className="text-[11px] font-medium tracking-tight leading-none">
                      Ledger
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectTab('profile')}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'profile' ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  <User
                    className="w-5 h-5"
                    strokeWidth={activeTab === 'profile' ? 2.25 : 1.75}
                  />
                  <span className="text-[11px] font-medium tracking-tight leading-none">
                    Profile
                  </span>
                </button>
              </>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
