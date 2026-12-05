import { AlertTriangle, Crown, Shield, X } from 'lucide-react';
import { useState } from 'react';
import { countBlueprintOperations } from '../shared/blueprintHelpers';
import type { BuildMode, DiscordGuildSummary, ServerBlueprint, UserTier } from '../shared/types';

interface BuildModalProps {
  open: boolean;
  guild: DiscordGuildSummary | null;
  blueprint: ServerBlueprint;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmBuild: (params: {
    mode: BuildMode;
    tier: UserTier;
    wipeConfirmation?: string;
  }) => void;
}

export function BuildModal({
  open,
  guild,
  blueprint,
  submitting,
  error,
  onClose,
  onConfirmBuild,
}: BuildModalProps) {
  const [mode, setMode] = useState<BuildMode>('safe');
  const [tier, setTier] = useState<UserTier>('vip');
  const [wipeStepOneChecked, setWipeStepOneChecked] = useState(false);
  const [wipeTypedName, setWipeTypedName] = useState('');

  if (!open || !guild) return null;

  const totalOps = countBlueprintOperations(blueprint);
  const totalChannels = blueprint.categories.reduce((acc, c) => acc + c.channels.length, 0);
  const isWipeValid =
    mode === 'safe' || (wipeStepOneChecked && wipeTypedName.trim() === guild.name.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWipeValid || submitting) return;
    onConfirmBuild({
      mode,
      tier,
      wipeConfirmation: mode === 'wipe' ? wipeTypedName.trim() : undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="build-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#141821] border border-[#272E3F] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#272E3F] flex items-center justify-between">
          <div>
            <h2 id="build-modal-title" className="text-base font-bold text-white">
              تأكيد بدء البناء الفعلي
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              السيرفر المستهدف: {guild.name} · {blueprint.roles.length} رتب · {totalChannels} قناة ({totalOps} عملية API)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة البناء"
            className="p-1.5 text-[#94A3B8] hover:text-white rounded-md hover:bg-[#1E2534]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Build Mode Selector */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#CBD5E1]">وضع التنفيذ (Build Mode)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('safe');
                  setWipeStepOneChecked(false);
                  setWipeTypedName('');
                }}
                className={`text-right p-4 rounded-lg border transition-colors ${
                  mode === 'safe'
                    ? 'bg-[#172521] border-[#16A34A] text-white'
                    : 'bg-[#0E1117] border-[#272E3F] text-[#CBD5E1] hover:border-[#3A4560]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Shield className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />
                  <span>Safe Mode — بناء آمن</span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
                  يضيف التصنيفات والقنوات والرتب الجديدة فوق البنية الحالية دون حذف أي عنصر قائم.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('wipe')}
                className={`text-right p-4 rounded-lg border transition-colors ${
                  mode === 'wipe'
                    ? 'bg-[#2A1619] border-[#DC2626] text-white'
                    : 'bg-[#0E1117] border-[#272E3F] text-[#CBD5E1] hover:border-[#3A4560]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />
                  <span>Wipe Mode — تنظيف شامل</span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
                  يأخذ نسخة Snapshot JSON ثم يحذف القنوات والرتب الأدنى من البوت ويبني السيرفر من الصفر.
                </p>
              </button>
            </div>
          </div>

          {/* Wipe Mode Double Confirmation */}
          {mode === 'wipe' && (
            <div className="p-4 rounded-lg bg-[#241316] border border-[#DC2626]/60 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-[#FCA5A5] leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  تأكيد مزدوج مطلوب لوضع التنظيف الشامل (Wipe Mode): سيتم حفظ نسخة احتياطية Snapshot JSON قبل الحذف، ويمكنك التراجع (Rollback) بعد التنفيذ.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={wipeStepOneChecked}
                  onChange={(e) => setWipeStepOneChecked(e.target.checked)}
                  className="accent-[#DC2626]"
                />
                <span>أفهم أنه سيتم حذف القنوات والرتب الحالية وإعادة البناء من الصفر.</span>
              </label>

              <div>
                <label htmlFor="wipe-confirm-input" className="block text-xs text-[#FCA5A5] mb-1.5">
                  اكتب اسم السيرفر بالضبط للتأكيد النهائي:{' '}
                  <span className="font-semibold text-white">{guild.name}</span>
                </label>
                <input
                  id="wipe-confirm-input"
                  type="text"
                  value={wipeTypedName}
                  onChange={(e) => setWipeTypedName(e.target.value)}
                  placeholder={guild.name}
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#DC2626]/50 text-sm text-white focus:outline-none focus:border-[#EF4444]"
                />
              </div>
            </div>
          )}

          {/* Priority Queue Tier */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#CBD5E1]">
              أولوية قائمة الانتظار (Priority Queue)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTier('vip')}
                className={`text-right p-3.5 rounded-lg border transition-colors ${
                  tier === 'vip'
                    ? 'bg-[#252014] border-[#D97706] text-white'
                    : 'bg-[#0E1117] border-[#272E3F] text-[#CBD5E1] hover:border-[#3A4560]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Crown className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                    <span>Premium / VIP</span>
                  </span>
                  <span className="text-xs font-mono text-[#F59E0B] tabular-nums">Priority 1</span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1">
                  يتجاوز قائمة الانتظار القياسية ويحصل على أولوية تنفيذ فورية.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTier('free')}
                className={`text-right p-3.5 rounded-lg border transition-colors ${
                  tier === 'free'
                    ? 'bg-[#1D2436] border-[#5865F2] text-white'
                    : 'bg-[#0E1117] border-[#272E3F] text-[#CBD5E1] hover:border-[#3A4560]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Standard / Free</span>
                  <span className="text-xs font-mono text-[#94A3B8] tabular-nums">Priority 10</span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1">
                  يدخل في القائمة القياسية بالتسلسل الآمن (FIFO).
                </p>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-md bg-[#2A1619] border border-[#DC2626] text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-[#272E3F] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#CBD5E1] hover:text-white hover:bg-[#1E2534] transition-colors whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={!isWipeValid || submitting}
              className={`px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                mode === 'wipe'
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                  : 'bg-[#5865F2] hover:bg-[#4752C4]'
              }`}
            >
              {submitting
                ? 'جارٍ الإرسال إلى الطابور...'
                : mode === 'wipe'
                  ? 'تأكيد التنظيف وبدء البناء'
                  : 'موافقة وبدء البناء'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
