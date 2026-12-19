import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  BookmarkSimple,
  Books,
  Check,
  Compass,
  Copy,
  Flame,
  MagnifyingGlass,
  Rows,
  SealCheck,
  ShieldWarning,
  Shuffle,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import {
  ALL_DROPS,
  CREDIT_PROFILES,
  TOPICS,
  TOPIC_MAP,
  VAULT_COUNTS,
  type DropItem,
  type TopicId,
} from './data/vaultIndex';
import { setSakugaVfxEnabled } from './lib/sakugaFx';
import { SakugaButton } from './components/SakugaButton';
import { SakugaToggle } from './components/SakugaToggle';
import { DropCard } from './components/DropCard';
import { SiteFavicon } from './components/SiteFavicon';
import { CommandPalette } from './components/CommandPalette';
import { UnlockGate } from './components/UnlockGate';
import { GATE_CONFIG } from './config/gateConfig';

const SAVED_STORAGE_KEY = 'bookmark_vault_saved_v1';
const PAGE_STEP = 48;

type QuickFilter = 'all' | 'viral' | 'free' | 'oss' | 'nosignup';
type SortMode = 'curated' | 'az';
type ViewMode = 'grid' | 'list';

const SPOTLIGHT_NAMES = ['LMArena', 'React Bits', 'Moviexo', 'Cobalt'];

async function copyPlainText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // fallback
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GATE_CONFIG.storageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [selectedTopic, setSelectedTopic] = useState<'all' | TopicId>('all');

  const handleUnlock = () => {
    try {
      localStorage.setItem(GATE_CONFIG.storageKey, 'true');
    } catch {
      // ignore storage errors
    }
    setUnlocked(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [nsfwEnabled, setNsfwEnabled] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [vfxEnabled, setVfxEnabled] = useState(true);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('curated');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [showAll, setShowAll] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [copiedSavedList, setCopiedSavedList] = useState(false);
  const [savedExportSignal, setSavedExportSignal] = useState(0);
  const savedCopyTimerRef = useRef<number | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setSakugaVfxEnabled(vfxEnabled);
  }, [vfxEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    return () => {
      if (savedCopyTimerRef.current) window.clearTimeout(savedCopyTimerRef.current);
    };
  }, []);

  // Global ⌘K / Ctrl+K and '/' command search shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.key === '/' && !paletteOpen) {
        const active = document.activeElement as HTMLElement | null;
        const isTyping =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          setPaletteOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const spotlightDrops = useMemo(
    () =>
      SPOTLIGHT_NAMES.map((name) => ALL_DROPS.find((d) => d.name === name)).filter(
        (d): d is NonNullable<typeof d> => !!d
      ),
    []
  );

  const topicStats = useMemo(() => {
    const counts: Record<string, { total: number; viral: number }> = {};
    for (const t of TOPICS) {
      const subset = ALL_DROPS.filter((d) => d.topic === t.id);
      counts[t.id] = {
        total: subset.length,
        viral: subset.filter((d) => d.featured).length,
      };
    }
    return counts;
  }, []);

  const isAdultGateLocked = selectedTopic === 'adult' && !nsfwEnabled;

  const filteredDrops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = ALL_DROPS.filter((item) => {
      if (item.nsfw && !nsfwEnabled) return false;
      if (selectedTopic !== 'all' && item.topic !== selectedTopic) return false;
      if (savedOnly && !savedSet.has(item.id)) return false;

      if (quickFilter === 'viral' && !item.featured) return false;
      if (
        quickFilter === 'free' &&
        !item.tags.some((t) => t.toLowerCase().includes('free'))
      )
        return false;
      if (
        quickFilter === 'oss' &&
        !item.tags.some((t) => t.toLowerCase().includes('open source'))
      )
        return false;
      if (
        quickFilter === 'nosignup' &&
        !item.tags.some((t) => t.toLowerCase().includes('no sign-up'))
      )
        return false;

      if (!q) return true;
      const hay = `${item.indexCode} ${item.name} ${item.domain} ${item.tweetHook} ${TOPIC_MAP[item.topic].label} ${item.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    if (sortMode === 'az') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [nsfwEnabled, selectedTopic, savedOnly, savedSet, quickFilter, searchQuery, sortMode]);

  const shouldPaginate =
    selectedTopic === 'all' &&
    !searchQuery.trim() &&
    !savedOnly &&
    quickFilter === 'all' &&
    !showAll &&
    filteredDrops.length > visibleLimit;

  const visibleDrops = shouldPaginate
    ? filteredDrops.slice(0, visibleLimit)
    : filteredDrops;

  const jumpToDrop = useCallback((pick: DropItem, delayMs = 260) => {
    if (pick.nsfw) {
      setNsfwEnabled(true);
    }
    setSelectedTopic(pick.topic);
    setQuickFilter('all');
    setSavedOnly(false);
    setSearchQuery('');
    setShowAll(true);
    setHighlightedId(pick.id);
    window.setTimeout(() => {
      document.getElementById(pick.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, delayMs);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === pick.id ? null : curr));
    }, 3200);
  }, []);

  const handleRandomGem = () => {
    const pool = ALL_DROPS.filter((d) => !d.nsfw || nsfwEnabled);
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    jumpToDrop(pick, 340);
  };

  const handleTagClick = useCallback((tag: string) => {
    setSelectedTopic('all');
    setQuickFilter('all');
    setSearchQuery(tag);
    document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleCopySavedList = async () => {
    const savedDrops = ALL_DROPS.filter((d) => savedSet.has(d.id));
    if (!savedDrops.length) return;
    const lines = [
      `Bookmark Vault — My Saved Links (${savedDrops.length})`,
      '',
      ...savedDrops.map(
        (d, idx) => `${idx + 1}. ${d.name} (${d.url}) — ${d.tweetHook}`
      ),
    ];
    await copyPlainText(lines.join('\n'));
    setCopiedSavedList(true);
    setSavedExportSignal((n) => n + 1);
    if (savedCopyTimerRef.current) window.clearTimeout(savedCopyTimerRef.current);
    savedCopyTimerRef.current = window.setTimeout(() => setCopiedSavedList(false), 2000);
  };

  const activeAvailableTotal = nsfwEnabled ? VAULT_COUNTS.total : VAULT_COUNTS.sfw;
  const activeTopicMeta = selectedTopic === 'all' ? null : TOPIC_MAP[selectedTopic];

  return (
    <div id="top" className="min-h-[100dvh] flex flex-col">
      {/* Top Single-Line Studio Navbar */}
      <header className="sticky top-0 z-30 h-[64px] bg-[#F7F8FA]/92 backdrop-blur-md border-b border-[#E2E7F0]">
        <div className="max-w-[1300px] mx-auto h-full px-4 sm:px-7 flex items-center justify-between gap-3">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-[#0B0D11] no-underline shrink-0"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-[9px] bg-[#1A56DB] text-[#FFFFFF] shadow-[2px_2px_0_#0B0D11]">
              <Books size={17} weight="bold" />
            </span>
            <span className="font-display text-[16px] font-bold tracking-[-0.03em]">
              Bookmark Vault
            </span>
            <span className="hidden lg:inline-block font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[#FFFFFF] border border-[#E2E7F0] text-[#475569]">
              {VAULT_COUNTS.total} Sites · {VAULT_COUNTS.topics} Topics
            </span>
          </a>

          {/* Raycast-Style ⌘K Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open quick command search (Ctrl+K or Command+K)"
            className="hidden sm:inline-flex items-center justify-between gap-4 w-[240px] md:w-[290px] px-3 py-1.5 rounded-[9px] bg-[#FFFFFF] border border-[#CBD5E1] hover:border-[#1A56DB] text-[#64748B] hover:text-[#0B0D11] transition-colors cursor-pointer shadow-[0_1px_4px_rgba(11,13,17,0.04)]"
          >
            <span className="inline-flex items-center gap-2 text-[12.5px] font-medium truncate">
              <MagnifyingGlass size={14} weight="bold" className="text-[#1A56DB] shrink-0" />
              <span className="truncate">Quick jump {VAULT_COUNTS.total} sites...</span>
            </span>
            <kbd className="font-mono-tech text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[#F7F8FA] border border-[#E2E7F0] text-[#475569] shrink-0">
              ⌘K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            {/* Mobile Quick Search Icon */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open quick search"
              className="sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-[#FFFFFF] border border-[#CBD5E1] text-[#0B0D11] cursor-pointer"
            >
              <MagnifyingGlass size={15} weight="bold" />
            </button>

            {savedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSavedOnly((v) => !v);
                  document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono-tech text-[11px] font-semibold cursor-pointer transition-colors shrink-0 ${
                  savedOnly
                    ? 'bg-[#1A56DB] text-[#FFFFFF] border-[#1443AD]'
                    : 'bg-[#FFFFFF] text-[#0B0D11] border-[#CBD5E1] hover:border-[#1A56DB]'
                }`}
              >
                <BookmarkSimple size={13} weight="fill" />
                <span>Saved ({savedIds.length})</span>
              </button>
            )}

            {CREDIT_PROFILES.map((profile, idx) => (
              <a
                key={profile.handle}
                href={profile.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`${
                  idx === 1 ? 'hidden md:inline-flex' : 'inline-flex'
                } items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#CBD5E1] hover:border-[#1A56DB] transition-colors no-underline shrink-0`}
              >
                <img
                  src={profile.avatar}
                  alt={profile.displayName}
                  width={20}
                  height={20}
                  className="w-[20px] h-[20px] rounded-full object-cover"
                />
                <span className="font-mono-tech text-[11px] font-semibold text-[#0B0D11]">
                  {profile.handle}
                </span>
                <SealCheck size={13} weight="fill" className="text-[#1A56DB]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!unlocked ? (
          <UnlockGate onUnlock={handleUnlock} />
        ) : (
        <>
        {/* HERO SECTION — Editorial Asymmetric Split */}
        <section className="max-w-[1300px] mx-auto px-4 sm:px-7 pt-9 sm:pt-12 lg:pt-14 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Left Column */}
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFFFFF] border border-[#CBD5E1] shadow-[0_2px_8px_rgba(11,13,17,0.04)] mb-5">
                <Flame size={13} weight="fill" className="text-[#1A56DB]" />
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.07em] text-[#0B0D11]">
                  {VAULT_COUNTS.total} Viral X Bookmarks · {VAULT_COUNTS.topics} Topics
                </span>
              </div>

              <h1 className="font-display text-[42px] sm:text-[54px] lg:text-[60px] font-bold tracking-[-0.04em] leading-[0.98] text-[#0B0D11] mb-4">
                Every Viral Site
                <br />X Bookmarked
              </h1>

              <p className="text-[16px] font-medium leading-[1.6] text-[#475569] max-w-[46ch] mb-7">
                {VAULT_COUNTS.total} researched AI engines, UI motion kits, free 4K streaming
                hubs, privacy weapons, and an opt-in 18+ vault — sorted by topic.
              </p>

              {/* Sakuga Primary + Random Gem CTA */}
              <div className="flex flex-wrap items-center gap-3.5 mb-8">
                <SakugaButton
                  variant="primary"
                  onClick={() => {
                    window.setTimeout(() => {
                      document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
                    }, 460);
                  }}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Explore {VAULT_COUNTS.total} Sites</span>
                    <ArrowDown size={16} weight="bold" aria-hidden="true" />
                  </span>
                </SakugaButton>

                <SakugaButton variant="secondary" onClick={handleRandomGem}>
                  <span className="inline-flex items-center gap-2">
                    <Shuffle size={16} weight="bold" aria-hidden="true" />
                    <span>Random Gem</span>
                  </span>
                </SakugaButton>
              </div>

              {/* 3-Metric Editorial Telemetry Bar */}
              <div className="grid grid-cols-3 bg-[#FFFFFF] border border-[#CBD5E1] rounded-[12px] overflow-hidden divide-x divide-[#E2E7F0] shadow-[0_2px_10px_rgba(11,13,17,0.04)]">
                <div className="px-4 py-3.5">
                  <div className="font-display text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] leading-none text-[#0B0D11]">
                    {VAULT_COUNTS.total}
                  </div>
                  <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] mt-1.5">
                    Curated Sites
                  </div>
                </div>
                <div className="px-4 py-3.5">
                  <div className="font-display text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] leading-none text-[#1A56DB]">
                    {VAULT_COUNTS.topics}
                  </div>
                  <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] mt-1.5">
                    Topics
                  </div>
                </div>
                <div className="px-4 py-3.5 bg-[#FEF2F2]/65">
                  <div className="font-display text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] leading-none text-[#DC2626]">
                    {VAULT_COUNTS.nsfw}
                  </div>
                  <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#991B1B] mt-1.5">
                    18+ Opt-In
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Viral X Spotlight Bento + 18+ Vault Switch */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-[#FFFFFF] border border-[#CBD5E1] rounded-[16px] p-4 sm:p-5 shadow-[0_8px_28px_rgba(11,13,17,0.06)]">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#EEF1F6]">
                  <div className="flex items-center gap-2">
                    <Compass size={16} weight="bold" className="text-[#1A56DB]" />
                    <span className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B0D11]">
                      Most Bookmarked Drops
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaletteOpen(true)}
                    className="font-mono-tech text-[10.5px] font-semibold text-[#1A56DB] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                  >
                    PRESS ⌘K TO SEARCH
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {spotlightDrops.map((drop) => (
                    <a
                      key={drop.id}
                      href={drop.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block rounded-[11px] bg-[#F7F8FA] border border-[#E2E7F0] hover:border-[#1A56DB] hover:bg-[#EFF6FF]/60 p-3.5 no-underline transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <SiteFavicon domain={drop.domain} name={drop.name} size="sm" eager />
                          <span className="font-display text-[15px] font-bold text-[#0B0D11] group-hover:text-[#1A56DB] transition-colors truncate">
                            {drop.name}
                          </span>
                        </div>
                        <ArrowUpRight
                          size={14}
                          weight="bold"
                          className="text-[#64748B] group-hover:text-[#1A56DB] shrink-0"
                        />
                      </div>
                      <p className="text-[12px] font-medium leading-[1.45] text-[#475569] line-clamp-2 m-0">
                        {drop.tweetHook}
                      </p>
                      <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.05em] text-[#1A56DB] mt-2 truncate">
                        {TOPIC_MAP[drop.topic].shortLabel} · {drop.domain}
                      </div>
                    </a>
                  ))}
                </div>
              </div>

              {/* Opt-In 18+ Adult Vault Control Bar */}
              <div
                className={`rounded-[14px] border p-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                  nsfwEnabled
                    ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                    : 'bg-[#FFFFFF] border-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0 ${
                      nsfwEnabled
                        ? 'bg-[#DC2626] text-[#FFFFFF]'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    <ShieldWarning size={19} weight="bold" />
                  </span>
                  <div>
                    <div className="font-display text-[14.5px] font-bold text-[#0B0D11]">
                      18+ Adult / NSFW Vault ({VAULT_COUNTS.nsfw} sites)
                    </div>
                    <div className="text-[12px] font-medium text-[#64748B]">
                      {nsfwEnabled
                        ? 'Unlocked — 18+ sites are visible across search & Adult tab.'
                        : 'Hidden by default for safe browsing. Flip to unlock 18+.'}
                    </div>
                  </div>
                </div>

                <SakugaToggle
                  checked={nsfwEnabled}
                  onChange={setNsfwEnabled}
                  label={nsfwEnabled ? '18+ ON' : '18+ OFF'}
                  accentMode="nsfw"
                  size="sm"
                />
              </div>
            </div>
          </div>
        </section>

        {/* DIRECTORY VAULT SECTION (#vault) */}
        <section
          id="vault"
          className="max-w-[1300px] mx-auto px-4 sm:px-7 pt-6 pb-16 scroll-mt-[72px]"
        >
          {/* Directory Heading + Toggles + Search */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-5">
            <div className="flex items-baseline gap-3.5 flex-wrap">
              <h2 className="font-display text-[32px] sm:text-[38px] font-bold tracking-[-0.03em] leading-none text-[#0B0D11]">
                {selectedTopic === 'all' ? 'All Bookmarks' : TOPIC_MAP[selectedTopic].label}
              </h2>
              <span className="font-mono-tech text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#CBD5E1] text-[#1A56DB]">
                {filteredDrops.length} of {activeAvailableTotal} shown
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 sm:gap-5">
              <SakugaToggle
                checked={savedOnly}
                onChange={setSavedOnly}
                label="Saved only"
                caption={`${savedIds.length} bookmarked`}
                size="sm"
              />
              {savedIds.length > 0 && (
                <SakugaButton
                  variant="compact"
                  onClick={handleCopySavedList}
                  isActive={copiedSavedList}
                  doneSignal={savedExportSignal}
                  ariaLabel="Copy all bookmarked sites as a list"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {copiedSavedList ? (
                      <Check size={13} weight="bold" aria-hidden="true" />
                    ) : (
                      <Copy size={13} weight="bold" aria-hidden="true" />
                    )}
                    <span>{copiedSavedList ? 'List Copied!' : `Copy Saved (${savedIds.length})`}</span>
                  </span>
                </SakugaButton>
              )}
              <SakugaToggle
                checked={vfxEnabled}
                onChange={setVfxEnabled}
                label="Sakuga VFX"
                caption={vfxEnabled ? 'Impact ON' : 'Springs only'}
                size="sm"
              />

              <div className="w-full sm:w-[260px]">
                <label
                  htmlFor="drop-search"
                  className="block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[#64748B] mb-1"
                >
                  Filter {VAULT_COUNTS.total} sites
                </label>
                <div className="relative flex items-center">
                  <MagnifyingGlass
                    size={15}
                    weight="bold"
                    className="absolute left-3 text-[#64748B] pointer-events-none"
                  />
                  <input
                    id="drop-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="AI, React Bits, 4K, MCP, OSINT..."
                    className="w-full bg-[#FFFFFF] border border-[#CBD5E1] rounded-[9px] pl-9 pr-8 py-2 text-[13.5px] font-medium text-[#0B0D11] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1A56DB]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 text-[#64748B] hover:text-[#0B0D11] bg-transparent border-0 p-0.5 cursor-pointer"
                    >
                      <X size={14} weight="bold" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Topic Tabs + Quick Filters + View Switcher */}
          <div className="sticky top-[64px] z-20 -mx-4 sm:-mx-7 px-4 sm:px-7 py-3 mb-6 bg-[#F7F8FA]/95 backdrop-blur-md border-y border-[#E2E7F0]">
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 clean-scroll">
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic('all');
                  setShowAll(false);
                  setVisibleLimit(PAGE_STEP);
                }}
                className={`inline-flex items-center gap-2 shrink-0 px-3 py-1.5 rounded-[8px] border text-[12.5px] font-semibold cursor-pointer transition-colors ${
                  selectedTopic === 'all'
                    ? 'bg-[#0B0D11] text-[#FFFFFF] border-[#0B0D11]'
                    : 'bg-[#FFFFFF] text-[#334155] border-[#CBD5E1] hover:border-[#1A56DB] hover:text-[#1A56DB]'
                }`}
              >
                <span>All Topics</span>
                <span className="font-mono-tech text-[11px] opacity-75">
                  {activeAvailableTotal}
                </span>
              </button>

              {TOPICS.map((topic) => {
                const active = selectedTopic === topic.id;
                const isNsfwTab = !!topic.nsfw;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopic(topic.id)}
                    className={`inline-flex items-center gap-2 shrink-0 px-3 py-1.5 rounded-[8px] border text-[12.5px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? isNsfwTab
                          ? 'bg-[#DC2626] text-[#FFFFFF] border-[#991B1B]'
                          : 'bg-[#1A56DB] text-[#FFFFFF] border-[#1443AD]'
                        : isNsfwTab
                          ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] hover:border-[#DC2626]'
                          : 'bg-[#FFFFFF] text-[#334155] border-[#CBD5E1] hover:border-[#1A56DB] hover:text-[#1A56DB]'
                    }`}
                  >
                    <span>{topic.shortLabel}</span>
                    <span className="font-mono-tech text-[11px] opacity-80">
                      {topicStats[topic.id]?.total ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Tag, Sort & Grid/List View Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B] mr-1">
                  Filter:
                </span>
                {(
                  [
                    ['all', 'Everything'],
                    ['viral', 'Viral Picks'],
                    ['free', 'Free'],
                    ['oss', 'Open Source'],
                    ['nosignup', 'No Sign-Up'],
                  ] as Array<[QuickFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQuickFilter(key)}
                    className={`px-2.5 py-1 rounded-[6px] font-mono-tech text-[11px] font-semibold border cursor-pointer transition-colors ${
                      quickFilter === key
                        ? 'bg-[#EFF6FF] text-[#1A56DB] border-[#1A56DB]'
                        : 'bg-[#FFFFFF] text-[#475569] border-[#E2E7F0] hover:text-[#0B0D11]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    Sort:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSortMode(sortMode === 'curated' ? 'az' : 'curated')}
                    className="px-2.5 py-1 rounded-[6px] font-mono-tech text-[11px] font-semibold bg-[#FFFFFF] border border-[#CBD5E1] text-[#0B0D11] hover:border-[#1A56DB] cursor-pointer"
                  >
                    {sortMode === 'curated' ? 'Curated Order' : 'A → Z'}
                  </button>
                </div>

                {/* Grid vs Compact List View Switcher */}
                <div
                  role="group"
                  aria-label="Layout view"
                  className="inline-flex items-center rounded-[7px] bg-[#FFFFFF] border border-[#CBD5E1] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-pressed={viewMode === 'grid'}
                    aria-label="Card grid view"
                    title="Grid view"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] font-mono-tech text-[11px] font-semibold border-0 cursor-pointer transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-[#0B0D11] text-[#FFFFFF]'
                        : 'bg-transparent text-[#64748B] hover:text-[#0B0D11]'
                    }`}
                  >
                    <SquaresFour size={13} weight="bold" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-pressed={viewMode === 'list'}
                    aria-label="Compact list view"
                    title="Compact list view"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] font-mono-tech text-[11px] font-semibold border-0 cursor-pointer transition-colors ${
                      viewMode === 'list'
                        ? 'bg-[#0B0D11] text-[#FFFFFF]'
                        : 'bg-transparent text-[#64748B] hover:text-[#0B0D11]'
                    }`}
                  >
                    <Rows size={13} weight="bold" />
                    <span className="hidden sm:inline">List</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Editorial Active Topic Banner */}
          {activeTopicMeta && !isAdultGateLocked && (
            <div
              className={`mb-5 rounded-[12px] border px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                activeTopicMeta.nsfw
                  ? 'bg-[#FEF2F2]/70 border-[#FECACA]'
                  : 'bg-[#FFFFFF] border-[#CBD5E1]'
              }`}
            >
              <div>
                <div className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B] mb-0.5">
                  Topic Brief
                </div>
                <p className="text-[13.5px] font-medium text-[#334155] m-0">
                  {activeTopicMeta.description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-tech text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F7F8FA] border border-[#E2E7F0] text-[#0B0D11]">
                  {topicStats[activeTopicMeta.id]?.total ?? 0} sites
                </span>
                {!activeTopicMeta.nsfw && (
                  <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1A56DB]">
                    <Flame size={11} weight="fill" />
                    <span>{topicStats[activeTopicMeta.id]?.viral ?? 0} viral picks</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 18+ Opt-In Gate Card when Adult Tab Selected While NSFW Is OFF */}
          {isAdultGateLocked ? (
            <div className="bg-[#FFFFFF] border-2 border-[#FECACA] rounded-[16px] p-8 sm:p-10 text-center max-w-[620px] mx-auto my-8 shadow-[0_10px_30px_rgba(220,38,38,0.08)]">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-[12px] bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] mb-4">
                <ShieldWarning size={26} weight="bold" />
              </span>
              <h3 className="font-display text-[24px] font-bold text-[#0B0D11] mb-2">
                18+ Adult / NSFW Section ({VAULT_COUNTS.nsfw} Sites)
              </h3>
              <p className="text-[14.5px] text-[#475569] mb-6 leading-relaxed">
                This topic contains links to adult entertainment, hentai, booru archives, live
                cams, and uncensored NSFW AI platforms. Confirm you are 18+ to reveal them.
              </p>
              <SakugaButton
                variant="compact"
                isNsfw
                onClick={() => setNsfwEnabled(true)}
                className="!px-5 !py-3 !text-[13px]"
              >
                I&apos;m 18+ — Unlock {VAULT_COUNTS.nsfw} Adult Sites
              </SakugaButton>
            </div>
          ) : visibleDrops.length > 0 ? (
            <>
              <div
                className={
                  viewMode === 'list'
                    ? 'flex flex-col gap-2.5'
                    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                }
              >
                {visibleDrops.map((item) => (
                  <DropCard
                    key={item.id}
                    item={item}
                    saved={savedSet.has(item.id)}
                    highlighted={highlightedId === item.id}
                    viewMode={viewMode}
                    onToggleSave={toggleSave}
                    onTagClick={handleTagClick}
                  />
                ))}
              </div>

              {shouldPaginate && (
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <SakugaButton
                    variant="secondary"
                    onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
                  >
                    Load {Math.min(PAGE_STEP, filteredDrops.length - visibleDrops.length)} More
                  </SakugaButton>
                  <SakugaButton variant="primary" onClick={() => setShowAll(true)}>
                    Show All {filteredDrops.length} Sites ({filteredDrops.length - visibleDrops.length}{' '}
                    remaining)
                  </SakugaButton>
                </div>
              )}
            </>
          ) : (
            <div className="bg-[#FFFFFF] border border-dashed border-[#CBD5E1] rounded-[14px] p-10 text-center">
              <p className="font-display text-[20px] font-bold text-[#0B0D11] mb-2">
                {savedOnly ? 'No bookmarks saved yet' : 'No matching sites found'}
              </p>
              <p className="text-[14px] text-[#475569] mb-5">
                {savedOnly
                  ? 'Tap the bookmark icon on any card to build your personal vault.'
                  : 'Try clearing your search or resetting topic filters.'}
              </p>
              <SakugaButton
                variant="secondary"
                onClick={() => {
                  setSelectedTopic('all');
                  setQuickFilter('all');
                  setSavedOnly(false);
                  setSearchQuery('');
                }}
              >
                Reset filters
              </SakugaButton>
            </div>
          )}
        </section>
        </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E2E7F0] bg-[#FFFFFF]">
        <div className="max-w-[1300px] mx-auto px-4 sm:px-7 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-mono-tech text-[11.5px] text-[#64748B]">
          <div>
            © 2026 Bookmark Vault · {VAULT_COUNTS.total} Curated Viral Web Picks ({VAULT_COUNTS.sfw}{' '}
            SFW + {VAULT_COUNTS.nsfw} 18+ Opt-In)
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {CREDIT_PROFILES.map((p, i) => (
              <span key={p.handle} className="inline-flex items-center gap-3">
                {i > 0 && <span className="text-[#CBD5E1]">/</span>}
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0B0D11] hover:text-[#1A56DB] font-semibold no-underline transition-colors"
                >
                  {p.displayName} ({p.handle})
                </a>
              </span>
            ))}
          </div>
        </div>
      </footer>

      {/* Raycast-Style ⌘K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        nsfwEnabled={nsfwEnabled}
        onClose={() => setPaletteOpen(false)}
        onSelectDrop={(item) => jumpToDrop(item, 220)}
      />
    </div>
  );
}
