import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  Settings2,
  Share2,
  Users,
  X,
} from 'lucide-react';
import type {
  SquadShare,
  SquadShareStatus,
  SquadSplit,
  SquadSplitStatus,
  SquadSplitTargetMode,
  UserSession,
} from '../types/wasdo';
import {
  buildSquadShareUrl,
  buildUpiDeepLink,
  calculatePerPersonSplitAmount,
  isValidUpiOrMobile,
  normalizeUpiVpa,
} from '../lib/payments';

export interface SquadSplitCreateSeed {
  bookingId?: string;
  passCode?: string;
  cafeId: string;
  cafeName: string;
  cafeLocation: string;
  cafeUpiId: string;
  cafePayeeName: string;
  stationLabel: string;
  seatAssigned: string;
  date: string;
  timeSlot: string;
  durationHours: number;
  totalAmount: number;
  suggestedSquadSize?: number;
  defaultCreatorPaid?: boolean;
}

interface SquadSplitModalProps {
  currentUser: UserSession;
  liveSplit: SquadSplit | null;
  shares: SquadShare[];
  createSeed: SquadSplitCreateSeed | null;
  loadingLiveSplit?: boolean;
  onClose: () => void;
  onCreateSplit: (params: {
    seed: SquadSplitCreateSeed;
    squadSize: number;
    splitTargetMode: SquadSplitTargetMode;
    targetUpiId: string;
    targetPayeeName: string;
    creatorPaid: boolean;
  }) => Promise<SquadSplit>;
  onUpdateSplitConfig: (
    squadId: string,
    updates: {
      squadSize?: number;
      totalAmount?: number;
      splitTargetMode?: SquadSplitTargetMode;
      targetUpiId?: string;
      targetPayeeName?: string;
      status?: SquadSplitStatus;
    }
  ) => Promise<void>;
  onUpsertMyShare: (params: {
    squadSplit: SquadSplit;
    userName: string;
    paymentStatus: SquadShareStatus;
    utr?: string;
  }) => Promise<void>;
  onHostMarkMemberShare: (params: {
    squadId: string;
    memberUserId: string;
    paymentStatus: SquadShareStatus;
  }) => Promise<void>;
}

const SQUAD_QUICK_SIZES = [2, 3, 4, 5, 6];

export function SquadSplitModal({
  currentUser,
  liveSplit,
  shares,
  createSeed,
  loadingLiveSplit = false,
  onClose,
  onCreateSplit,
  onUpdateSplitConfig,
  onUpsertMyShare,
  onHostMarkMemberShare,
}: SquadSplitModalProps) {
  const initialSquadSize = useMemo(
    () =>
      Math.max(
        2,
        Math.min(12, Math.round(createSeed?.suggestedSquadSize || 2))
      ),
    [createSeed?.suggestedSquadSize]
  );

  // Create-mode form state
  const [draftSquadSize, setDraftSquadSize] = useState(initialSquadSize);
  const [draftTargetMode, setDraftTargetMode] =
    useState<SquadSplitTargetMode>('cafe');
  const [draftHostUpi, setDraftHostUpi] = useState('');
  const [draftHostName, setDraftHostName] = useState(currentUser.name);
  const [draftCreatorPaid, setDraftCreatorPaid] = useState(
    Boolean(createSeed?.defaultCreatorPaid)
  );

  // Live-room UI state
  const [showHostSettings, setShowHostSettings] = useState(false);
  const [editSquadSize, setEditSquadSize] = useState(liveSplit?.squadSize ?? 2);
  const [editTargetMode, setEditTargetMode] = useState<SquadSplitTargetMode>(
    liveSplit?.splitTargetMode ?? 'cafe'
  );
  const [editUpiId, setEditUpiId] = useState(liveSplit?.targetUpiId ?? '');
  const [editPayeeName, setEditPayeeName] = useState(
    liveSplit?.targetPayeeName ?? ''
  );

  const myShare = useMemo(
    () => shares.find((s) => s.userId === currentUser.uid) || null,
    [shares, currentUser.uid]
  );

  const [utrInput, setUtrInput] = useState(myShare?.utr || '');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setDraftSquadSize(initialSquadSize);
    setDraftCreatorPaid(Boolean(createSeed?.defaultCreatorPaid));
    setDraftHostName(currentUser.name);
  }, [initialSquadSize, createSeed?.defaultCreatorPaid, currentUser.name]);

  useEffect(() => {
    if (!liveSplit) return;
    setEditSquadSize(liveSplit.squadSize);
    setEditTargetMode(liveSplit.splitTargetMode);
    setEditUpiId(liveSplit.targetUpiId);
    setEditPayeeName(liveSplit.targetPayeeName);
  }, [
    liveSplit?.id,
    liveSplit?.squadSize,
    liveSplit?.splitTargetMode,
    liveSplit?.targetUpiId,
    liveSplit?.targetPayeeName,
  ]);

  useEffect(() => {
    if (myShare?.utr !== undefined) {
      setUtrInput(myShare.utr);
    }
  }, [myShare?.utr]);

  const activeShareAmount = liveSplit
    ? liveSplit.perPersonAmount
    : createSeed
      ? calculatePerPersonSplitAmount(createSeed.totalAmount, draftSquadSize)
      : 0;

  const myUpiDeepLink = useMemo(() => {
    if (!liveSplit) return '';
    return buildUpiDeepLink({
      upiTarget: liveSplit.targetUpiId,
      payeeName: liveSplit.targetPayeeName,
      amountInr: liveSplit.perPersonAmount,
      transactionRef: `SQD${liveSplit.id.replace(/[^A-Za-z0-9]/g, '').slice(-10)}`,
      note: `Wasdo Split ${liveSplit.cafeName} ${liveSplit.date}`,
    });
  }, [liveSplit]);

  useEffect(() => {
    if (!myUpiDeepLink) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    setQrError(false);
    QRCode.toDataURL(myUpiDeepLink, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError(true);
      });
    return () => {
      active = false;
    };
  }, [myUpiDeepLink]);

  const handleCreateSubmit = async () => {
    if (!createSeed) return;
    setError('');

    const targetUpiRaw =
      draftTargetMode === 'host' ? draftHostUpi.trim() : createSeed.cafeUpiId;
    if (draftTargetMode === 'host' && !isValidUpiOrMobile(targetUpiRaw)) {
      setError('Enter your valid UPI ID (e.g. name@okaxis) or 10-digit mobile number.');
      return;
    }

    const targetPayeeName =
      draftTargetMode === 'host'
        ? draftHostName.trim() || currentUser.name
        : createSeed.cafePayeeName || createSeed.cafeName;

    setBusyAction('create');
    try {
      await onCreateSplit({
        seed: createSeed,
        squadSize: draftSquadSize,
        splitTargetMode: draftTargetMode,
        targetUpiId: normalizeUpiVpa(targetUpiRaw),
        targetPayeeName,
        creatorPaid: draftCreatorPaid,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create squad split.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveHostSettings = async () => {
    if (!liveSplit) return;
    setError('');

    const minAllowedSize = Math.max(2, liveSplit.memberIds.length);
    const nextSize = Math.max(minAllowedSize, Math.min(12, editSquadSize));
    const trimmedUpi = editUpiId.trim();
    if (!isValidUpiOrMobile(trimmedUpi)) {
      setError('Enter a valid target UPI ID or 10-digit mobile number.');
      return;
    }

    setBusyAction('settings');
    try {
      await onUpdateSplitConfig(liveSplit.id, {
        squadSize: nextSize,
        totalAmount: liveSplit.totalAmount,
        splitTargetMode: editTargetMode,
        targetUpiId: normalizeUpiVpa(trimmedUpi),
        targetPayeeName: editPayeeName.trim() || liveSplit.creatorName,
      });
      setShowHostSettings(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update squad settings.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSplitStatus = async (nextStatus: SquadSplitStatus) => {
    if (!liveSplit) return;
    setError('');
    setBusyAction('status');
    try {
      await onUpdateSplitConfig(liveSplit.id, { status: nextStatus });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update split status.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleMyShareAction = async (nextStatus: SquadShareStatus) => {
    if (!liveSplit) return;
    const cleanedUtr = utrInput.trim();
    if (cleanedUtr && !/^[A-Za-z0-9]{6,32}$/.test(cleanedUtr)) {
      setError('Enter a valid UTR / Reference ID (6–32 alphanumeric characters) or leave blank.');
      return;
    }
    setError('');
    setBusyAction('my-share');
    try {
      await onUpsertMyShare({
        squadSplit: liveSplit,
        userName: currentUser.name,
        paymentStatus: nextStatus,
        utr: cleanedUtr || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save your share status.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!liveSplit) return;
    try {
      await navigator.clipboard.writeText(buildSquadShareUrl(liveSplit.id));
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError('Clipboard permission blocked. Share the URL directly.');
    }
  };

  const handleCopySquadSummary = async () => {
    if (!liveSplit) return;
    const shareUrl = buildSquadShareUrl(liveSplit.id);
    const receiverLabel =
      liveSplit.splitTargetMode === 'host'
        ? `${liveSplit.targetPayeeName} (${liveSplit.targetUpiId})`
        : `${liveSplit.cafeName} (${liveSplit.targetUpiId})`;
    const text = [
      `Wasdo Squad Split — ${liveSplit.cafeName}`,
      `${liveSplit.stationLabel} (${liveSplit.seatAssigned}) · ${liveSplit.date} ${liveSplit.timeSlot} (${liveSplit.durationHours}h)`,
      `Total: ₹${liveSplit.totalAmount} ÷ ${liveSplit.squadSize} friends = ₹${liveSplit.perPersonAmount.toFixed(2)} each`,
      `Pay via UPI to: ${receiverLabel}`,
      `Join & mark paid: ${shareUrl}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setError('Clipboard permission blocked.');
    }
  };

  const handleCopyUpiDeepLink = async () => {
    if (!myUpiDeepLink) return;
    try {
      await navigator.clipboard.writeText(myUpiDeepLink);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setError('Clipboard permission blocked. Scan the QR code instead.');
    }
  };

  const isCreator = Boolean(liveSplit && liveSplit.creatorId === currentUser.uid);
  const isMember = Boolean(
    liveSplit && liveSplit.memberIds.includes(currentUser.uid)
  );
  const slotsFullForNewJoiner = Boolean(
    liveSplit && !isMember && liveSplit.memberIds.length >= liveSplit.squadSize
  );
  const paidShares = shares.filter((s) => s.paymentStatus === 'paid');
  const paidCount = paidShares.length;
  const collectedTotal = liveSplit
    ? Math.min(liveSplit.totalAmount, paidCount * liveSplit.perPersonAmount)
    : 0;

  const remainingSlots = liveSplit
    ? Math.max(0, liveSplit.squadSize - shares.length)
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wasdo-squad-split-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#6B7280] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {liveSplit
                  ? `Squad UPI Split · ${liveSplit.status === 'settled' ? 'Settled' : liveSplit.status === 'cancelled' ? 'Cancelled' : 'Open'}`
                  : 'Split Bill & Share UPI'}
              </span>
            </p>
            <h2
              id="wasdo-squad-split-title"
              className="text-base sm:text-lg font-bold tracking-tight text-[#111827] truncate mt-0.5"
            >
              {liveSplit?.cafeName || createSeed?.cafeName || 'Squad Split'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close squad split"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto bg-white">
          {loadingLiveSplit && !liveSplit && !createSeed ? (
            <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center">
              <p className="text-sm font-medium text-[#111827]">
                Loading squad split room...
              </p>
              <p className="text-xs text-[#6B7280] mt-1">
                Syncing live UPI shares from cloud.
              </p>
            </div>
          ) : !liveSplit && !createSeed ? (
            <div className="p-8 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl text-center space-y-2">
              <p className="text-sm font-semibold text-[#111827]">
                Squad split not found
              </p>
              <p className="text-xs text-[#6B7280]">
                Ask the booking host to copy and resend a fresh Wasdo squad invite link.
              </p>
            </div>
          ) : !liveSplit && createSeed ? (
            <>
              {/* CREATE MODE: Summary */}
              <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-2.5">
                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[#E5E7EB]">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#111827] truncate">
                      {createSeed.stationLabel}
                    </p>
                    <p className="text-xs text-[#6B7280] font-mono mt-0.5 truncate">
                      {createSeed.seatAssigned} · {createSeed.date}{' '}
                      {createSeed.timeSlot} ({createSeed.durationHours}h)
                    </p>
                    {createSeed.passCode && (
                      <p className="text-[11px] font-mono text-[#6B7280] mt-0.5">
                        Pass {createSeed.passCode}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-[#6B7280]">Total Bill</p>
                    <p className="font-mono text-base font-bold text-[#111827] tabular-nums">
                      ₹{createSeed.totalAmount}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <span className="text-xs text-[#4B5563]">
                    Split equally ({draftSquadSize} players)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#111827] font-mono text-sm font-bold text-[#111827] tabular-nums">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    ₹{activeShareAmount.toFixed(2)} / person
                  </span>
                </div>
              </div>

              {/* Squad Size Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#374151]">
                    Number of Friends in Squad
                  </label>
                  <span className="font-mono text-xs text-[#6B7280] tabular-nums">
                    2 – 12 players
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setDraftSquadSize((n) => Math.max(2, n - 1))}
                    disabled={draftSquadSize <= 2}
                    className="w-10 h-10 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#111827] hover:border-[#111827] disabled:opacity-40 cursor-pointer"
                  >
                    −
                  </button>
                  {SQUAD_QUICK_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setDraftSquadSize(sz)}
                      className={`h-10 px-3.5 rounded-xl border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                        draftSquadSize === sz
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#111827]'
                      }`}
                    >
                      {sz}P
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDraftSquadSize((n) => Math.min(12, n + 1))}
                    disabled={draftSquadSize >= 12}
                    className="w-10 h-10 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#111827] hover:border-[#111827] disabled:opacity-40 cursor-pointer"
                  >
                    +
                  </button>
                  {draftSquadSize > 6 && (
                    <span className="font-mono text-xs font-semibold text-[#111827] px-2">
                      {draftSquadSize}P selected
                    </span>
                  )}
                </div>
              </div>

              {/* Split UPI Target Choice */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#374151]">
                  Where should friends send their ₹{activeShareAmount.toFixed(2)} UPI split?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDraftTargetMode('cafe')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      draftTargetMode === 'cafe'
                        ? 'bg-[#F8F9FA] border-[#111827]'
                        : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      Direct to Cafe UPI
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] mt-0.5 truncate">
                      {createSeed.cafeUpiId}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftTargetMode('host')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      draftTargetMode === 'host'
                        ? 'bg-[#F8F9FA] border-[#111827]'
                        : 'bg-white border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      To My UPI (I Collect)
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      Friends reimburse you directly
                    </p>
                  </button>
                </div>

                {draftTargetMode === 'host' && (
                  <div className="p-3.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl space-y-3">
                    <div>
                      <label
                        htmlFor="squad-host-upi"
                        className="block text-xs font-medium text-[#374151] mb-1"
                      >
                        Your UPI ID or 10-digit Mobile
                      </label>
                      <input
                        id="squad-host-upi"
                        type="text"
                        value={draftHostUpi}
                        onChange={(e) => setDraftHostUpi(e.target.value)}
                        placeholder="e.g. rahul@okaxis or 9876543210"
                        className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827] focus:border-[#111827]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="squad-host-name"
                        className="block text-xs font-medium text-[#374151] mb-1"
                      >
                        Payee Name Shown in UPI Apps
                      </label>
                      <input
                        id="squad-host-name"
                        type="text"
                        value={draftHostName}
                        onChange={(e) => setDraftHostName(e.target.value)}
                        placeholder={currentUser.name}
                        className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-lg text-xs text-[#111827] focus:border-[#111827]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Creator self-paid toggle */}
              <label className="flex items-start gap-2.5 p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftCreatorPaid}
                  onChange={(e) => setDraftCreatorPaid(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111827] cursor-pointer"
                />
                <span className="text-xs text-[#374151] leading-relaxed">
                  Mark my own share (₹{activeShareAmount.toFixed(2)}) as{' '}
                  <strong className="text-[#111827]">Paid</strong> right away
                  {draftTargetMode === 'host'
                    ? ' (recommended when you already paid the cafe).'
                    : '.'}
                </span>
              </label>

              {error && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {error}
                </p>
              )}
            </>
          ) : liveSplit ? (
            <>
              {/* LIVE ROOM MODE: Bill & Target Summary */}
              <div className="p-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#111827] truncate">
                      {liveSplit.stationLabel}
                    </p>
                    <p className="text-xs text-[#6B7280] font-mono mt-0.5">
                      {liveSplit.seatAssigned} · {liveSplit.date}{' '}
                      {liveSplit.timeSlot} ({liveSplit.durationHours}h)
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-1">
                      Host: <span className="font-medium text-[#111827]">{liveSplit.creatorName}</span>
                      {liveSplit.passCode ? ` · Pass ${liveSplit.passCode}` : ''}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#111827] text-[#111827] font-mono text-sm font-bold tabular-nums shrink-0">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>₹{liveSplit.perPersonAmount.toFixed(2)} / person</span>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-[#6B7280]">Total Bill</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                      ₹{liveSplit.totalAmount} ÷ {liveSplit.squadSize} friends
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6B7280]">
                      {liveSplit.splitTargetMode === 'host'
                        ? 'Paying to Host UPI'
                        : 'Paying to Cafe UPI'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#111827] truncate">
                      {liveSplit.targetUpiId}
                    </dd>
                  </div>
                </dl>

                {/* Share Actions */}
                <div className="pt-2 border-t border-[#E5E7EB] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="flex-1 min-w-[140px] h-10 px-3 rounded-xl bg-[#111827] text-white text-xs font-medium hover:bg-[#1F2937] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Invite Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Copy Invite Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySquadSummary}
                    className="flex-1 min-w-[140px] h-10 px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Summary Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Copy WhatsApp Text</span>
                      </>
                    )}
                  </button>

                  {isCreator && liveSplit.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => setShowHostSettings((v) => !v)}
                      aria-label="Host split settings"
                      className="h-10 px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Host Settings Drawer */}
              {isCreator && showHostSettings && liveSplit.status !== 'cancelled' && (
                <div className="p-4 bg-[#F8F9FA] border border-[#111827] rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#111827]">
                      Host Split Settings
                    </p>
                    {liveSplit.status === 'open' ? (
                      <button
                        type="button"
                        disabled={busyAction === 'status'}
                        onClick={() => void handleToggleSplitStatus('settled')}
                        className="text-xs font-medium text-[#111827] underline cursor-pointer disabled:opacity-50"
                      >
                        Mark All Settled
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction === 'status'}
                        onClick={() => void handleToggleSplitStatus('open')}
                        className="text-xs font-medium text-[#111827] underline cursor-pointer disabled:opacity-50"
                      >
                        Reopen Split
                      </button>
                    )}
                  </div>

                  {liveSplit.status === 'open' && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Squad Size ({Math.max(2, liveSplit.memberIds.length)}–12)
                          </label>
                          <input
                            type="number"
                            min={Math.max(2, liveSplit.memberIds.length)}
                            max={12}
                            value={editSquadSize}
                            onChange={(e) =>
                              setEditSquadSize(Number(e.target.value) || 2)
                            }
                            className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Receiver Mode
                          </label>
                          <select
                            value={editTargetMode}
                            onChange={(e) =>
                              setEditTargetMode(
                                e.target.value === 'host' ? 'host' : 'cafe'
                              )
                            }
                            className="w-full h-10 px-2.5 bg-white border border-[#E5E7EB] rounded-lg text-xs text-[#111827]"
                          >
                            <option value="cafe">Cafe UPI</option>
                            <option value="host">My Host UPI</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Target UPI ID
                          </label>
                          <input
                            type="text"
                            value={editUpiId}
                            onChange={(e) => setEditUpiId(e.target.value)}
                            className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-lg font-mono text-xs text-[#111827]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Payee Name
                          </label>
                          <input
                            type="text"
                            value={editPayeeName}
                            onChange={(e) => setEditPayeeName(e.target.value)}
                            className="w-full h-10 px-3 bg-white border border-[#E5E7EB] rounded-lg text-xs text-[#111827]"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction === 'settings'}
                        onClick={() => void handleSaveHostSettings()}
                        className="w-full h-10 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer disabled:opacity-50"
                      >
                        {busyAction === 'settings'
                          ? 'Saving Changes...'
                          : `Save (₹${calculatePerPersonSplitAmount(
                              liveSplit.totalAmount,
                              Math.max(
                                Math.max(2, liveSplit.memberIds.length),
                                Math.min(12, editSquadSize)
                              )
                            ).toFixed(2)} / person)`}
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Pay My Split Share Section (when split is open) */}
              {liveSplit.status === 'open' && !slotsFullForNewJoiner && (
                <div className="p-4 bg-white border border-[#E5E7EB] rounded-2xl space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      Your Split Share
                    </h3>
                    <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                      ₹{liveSplit.perPersonAmount.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl">
                    <div className="p-2 bg-white border border-[#E5E7EB] rounded-xl shrink-0">
                      {qrDataUrl && !qrError ? (
                        <img
                          src={qrDataUrl}
                          alt={`UPI QR to pay ₹${liveSplit.perPersonAmount.toFixed(2)}`}
                          className="w-28 h-28 block"
                        />
                      ) : (
                        <div className="w-28 h-28 flex items-center justify-center text-[11px] text-[#6B7280] text-center">
                          {qrError ? 'Use UPI button' : 'Loading QR...'}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      <a
                        href={myUpiDeepLink}
                        target="_top"
                        className="w-full h-10 px-3 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] inline-flex items-center justify-center gap-1.5 tabular-nums"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Pay ₹{liveSplit.perPersonAmount.toFixed(2)} via UPI
                        </span>
                      </a>

                      <button
                        type="button"
                        onClick={handleCopyUpiDeepLink}
                        className="w-full h-9 px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] hover:border-[#111827] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>UPI Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy UPI Payment Link</span>
                          </>
                        )}
                      </button>

                      <p className="text-[11px] text-[#6B7280] leading-snug">
                        Pays {liveSplit.targetPayeeName} ({liveSplit.targetUpiId})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={utrInput}
                      onChange={(e) => {
                        setUtrInput(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Optional UTR / Reference ID"
                      className="flex-1 h-10 px-3 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs text-[#111827] focus:border-[#111827]"
                    />
                    {myShare?.paymentStatus === 'paid' ? (
                      <button
                        type="button"
                        disabled={busyAction === 'my-share'}
                        onClick={() => void handleMyShareAction('pending')}
                        className="h-10 px-4 rounded-xl border border-[#111827] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {busyAction === 'my-share'
                          ? 'Updating...'
                          : 'Switch to Pending'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction === 'my-share'}
                        onClick={() => void handleMyShareAction('paid')}
                        className="h-10 px-4 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {busyAction === 'my-share'
                          ? 'Saving...'
                          : isMember
                            ? 'Mark My Share Paid'
                            : 'Join & Mark Paid'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {slotsFullForNewJoiner && (
                <div className="p-3.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl text-xs text-[#374151]">
                  All {liveSplit.squadSize} slots in this squad split are claimed. Ask{' '}
                  <strong className="text-[#111827]">{liveSplit.creatorName}</strong>{' '}
                  to increase the squad size if more friends need to join.
                </div>
              )}

              {/* Live Collection Progress & Roster */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    Squad Collection Tracker
                  </h3>
                  <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                    {paidCount} / {liveSplit.squadSize} paid · ₹
                    {collectedTotal.toFixed(0)} / ₹{liveSplit.totalAmount}
                  </span>
                </div>

                <div
                  className="grid gap-1"
                  role="progressbar"
                  aria-valuenow={paidCount}
                  aria-valuemin={0}
                  aria-valuemax={liveSplit.squadSize}
                >
                  <div className="flex items-center gap-1">
                    {Array.from({ length: liveSplit.squadSize }).map((_, idx) => (
                      <div
                        key={`prog-seg-${idx}`}
                        className={`h-2 flex-1 rounded-full transition-colors ${
                          idx < paidCount ? 'bg-[#111827]' : 'bg-[#E5E7EB]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {shares.map((share) => {
                    const isSharePaid = share.paymentStatus === 'paid';
                    const isHostMember = share.userId === liveSplit.creatorId;
                    return (
                      <div
                        key={share.id}
                        className="p-3 bg-[#F8F9FA] border border-[#E5E7EB] rounded-xl flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {isSharePaid ? (
                              <CheckCircle2
                                className="w-4 h-4 text-[#111827] shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock
                                className="w-4 h-4 text-[#6B7280] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <p className="text-xs sm:text-sm font-medium text-[#111827] truncate">
                              {share.userName}
                              {share.userId === currentUser.uid ? ' (You)' : ''}
                              {isHostMember ? ' · Host' : ''}
                            </p>
                          </div>
                          {share.utr && (
                            <p className="text-[11px] font-mono text-[#6B7280] ml-5.5 mt-0.5 truncate">
                              UTR: {share.utr}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                            ₹{share.shareAmount.toFixed(2)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                              isSharePaid
                                ? 'bg-[#111827] text-white border-[#111827]'
                                : 'bg-white text-[#4B5563] border-[#E5E7EB]'
                            }`}
                          >
                            {isSharePaid ? 'Paid' : 'Pending'}
                          </span>
                          {isCreator &&
                            liveSplit.status === 'open' &&
                            share.userId !== currentUser.uid && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onHostMarkMemberShare({
                                    squadId: liveSplit.id,
                                    memberUserId: share.userId,
                                    paymentStatus: isSharePaid
                                      ? 'pending'
                                      : 'paid',
                                  })
                                }
                                className="text-[11px] font-medium text-[#111827] underline cursor-pointer"
                              >
                                {isSharePaid ? 'Undo' : 'Confirm'}
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}

                  {Array.from({ length: remainingSlots }).map((_, idx) => (
                    <div
                      key={`open-slot-${idx}`}
                      className="p-3 bg-white border border-dashed border-[#D1D5DB] rounded-xl flex items-center justify-between gap-3"
                    >
                      <span className="text-xs text-[#6B7280]">
                        Slot #{shares.length + idx + 1} · Waiting for friend to
                        open invite link
                      </span>
                      <span className="font-mono text-xs text-[#6B7280] tabular-nums">
                        ₹{liveSplit.perPersonAmount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {error}
                </p>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-[#E5E7EB] bg-[#F8F9FA] flex items-center gap-3">
          {!liveSplit && createSeed ? (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={busyAction === 'create'}
                className="flex-1 h-11 rounded-xl border border-[#E5E7EB] bg-white text-sm font-medium text-[#111827] hover:border-[#111827] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreateSubmit()}
                disabled={busyAction === 'create'}
                className="flex-2 h-11 px-5 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-50 tabular-nums"
              >
                {busyAction === 'create'
                  ? 'Creating Squad Split...'
                  : 'Create Squad Split & Get Link'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] transition-colors cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
