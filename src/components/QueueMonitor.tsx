import {
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Info,
  RotateCcw,
  StopCircle,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { BuildJob, BuildJobStatus } from '../shared/types';

interface QueueMonitorProps {
  jobs: BuildJob[];
  onCancelJob: (jobId: string) => void;
  onRollbackJob: (jobId: string) => void;
  onOpenBuildModal: () => void;
}

function getStatusMeta(status: BuildJobStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'queued':
      return { label: 'في الانتظار', colorClass: 'text-[#F59E0B]' };
    case 'snapshotting':
      return { label: 'نسخ احتياطي', colorClass: 'text-[#60A5FA]' };
    case 'wiping':
      return { label: 'تنظيف Wipe', colorClass: 'text-[#F97316]' };
    case 'building':
      return { label: 'قيد البناء', colorClass: 'text-[#818CF8]' };
    case 'completed':
      return { label: 'مكتمل', colorClass: 'text-[#22C55E]' };
    case 'rolling_back':
      return { label: 'جارٍ التراجع', colorClass: 'text-[#F59E0B]' };
    case 'rolled_back':
      return { label: 'تم التراجع (Rollback)', colorClass: 'text-[#94A3B8]' };
    case 'cancelled':
      return { label: 'ملغى', colorClass: 'text-[#94A3B8]' };
    case 'failed':
      return { label: 'فشل', colorClass: 'text-[#EF4444]' };
  }
}

export function QueueMonitor({
  jobs,
  onCancelJob,
  onRollbackJob,
  onOpenBuildModal,
}: QueueMonitorProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [showSnapshot, setShowSnapshot] = useState(false);

  const selectedJob =
    jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;

  const activeJobs = jobs.filter(
    (j) =>
      j.status === 'building' ||
      j.status === 'snapshotting' ||
      j.status === 'wiping' ||
      j.status === 'rolling_back'
  );
  const queuedJobs = jobs.filter((j) => j.status === 'queued');

  const handleRollback = async (jobId: string) => {
    setRollingBackId(jobId);
    try {
      await onRollbackJob(jobId);
    } finally {
      setRollingBackId(null);
    }
  };

  const downloadSnapshot = (job: BuildJob) => {
    if (!job.snapshot) return;
    const blob = new Blob([JSON.stringify(job.snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.snapshot.snapshotId}-${job.guildId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#272E3F]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            طابور التنفيذ وحالة البناء اللحظية
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            نظام أولويات (Priority 1 للـ VIP مقابل Priority 10 للمجاني) مع حماية Rate-Limit ونسخ Snapshot JSON للتراجع
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-[#94A3B8] tabular-nums">
          <span>قيد التنفيذ: {activeJobs.length}</span>
          <span aria-hidden="true">·</span>
          <span>في الانتظار: {queuedJobs.length}</span>
          <span aria-hidden="true">·</span>
          <span>الإجمالي: {jobs.length}</span>
        </div>
      </div>

      {jobs.length === 0 ? (
        <div className="border border-[#272E3F] rounded-lg bg-[#141821] p-10 text-center space-y-3">
          <p className="text-base font-semibold text-white">لا توجد عمليات بناء مسجلة بعد</p>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            صمّم السيرفر في المحرر المرئي ثم اضغط "بدء البناء" لتجربة طابور الأولويات (VIP / Free)، شريط التقدم الحي، والنسخ الاحتياطي.
          </p>
          <button
            type="button"
            onClick={onOpenBuildModal}
            className="mt-2 px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-sm font-semibold transition-colors"
          >
            إطلاق أول عملية بناء
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Priority Queue Table */}
          <div className="xl:col-span-7 border border-[#272E3F] rounded-lg bg-[#141821] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#272E3F] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">قائمة الانتظار والمهام (Priority Queue)</h2>
              <span className="text-xs text-[#8B98B0]">ترتيب تلقائي حسب الأولوية</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-[#272E3F] text-xs text-[#8B98B0]">
                    <th className="py-2.5 px-4 font-medium">السيرفر</th>
                    <th className="py-2.5 px-3 font-medium">الأولوية</th>
                    <th className="py-2.5 px-3 font-medium">الوضع</th>
                    <th className="py-2.5 px-3 font-medium">التقدم</th>
                    <th className="py-2.5 px-3 font-medium">الحالة</th>
                    <th className="py-2.5 px-4 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202636] text-xs">
                  {jobs.map((job) => {
                    const meta = getStatusMeta(job.status);
                    const isSelected = selectedJob?.id === job.id;
                    const canCancel =
                      job.status === 'queued' ||
                      job.status === 'building' ||
                      job.status === 'snapshotting' ||
                      job.status === 'wiping';
                    const canRollback = job.status === 'completed' || job.status === 'failed';

                    return (
                      <tr
                        key={job.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#1D2436]' : 'hover:bg-[#181D29]'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(job.id);
                              setShowSnapshot(false);
                            }}
                            className="text-right block w-full"
                          >
                            <span className="block font-semibold text-white truncate max-w-[180px]">
                              {job.guildName}
                            </span>
                            <span className="block font-mono text-[11px] text-[#8B98B0]">
                              {job.id}
                              {job.queuePosition > 0 ? ` · الترتيب #${job.queuePosition}` : ''}
                            </span>
                          </button>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums">
                          {job.tier === 'vip' ? (
                            <span className="inline-flex items-center gap-1 text-[#F59E0B] font-semibold">
                              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                              P1 VIP
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">P10 Free</span>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-mono text-[#CBD5E1]">
                          {job.mode === 'wipe' ? 'Wipe' : 'Safe'}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-white">
                          {job.progress}%
                        </td>

                        <td className={`py-3 px-3 whitespace-nowrap font-medium ${meta.colorClass}`}>
                          {meta.label}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => onCancelJob(job.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#232A3B] hover:bg-[#2D364D] text-[#E6EDF3] transition-colors"
                              >
                                <StopCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>إلغاء</span>
                              </button>
                            )}
                            {canRollback && (
                              <button
                                type="button"
                                disabled={rollingBackId === job.id}
                                onClick={() => void handleRollback(job.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2A1619] hover:bg-[#3A1E22] border border-[#DC2626]/50 text-[#FCA5A5] transition-colors disabled:opacity-45"
                              >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تراجع (Rollback)</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Job Live Progress & Execution Log */}
          {selectedJob && (
            <div className="xl:col-span-5 border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedJob.guildName}</h3>
                  <p className="text-xs text-[#8B98B0] font-mono mt-0.5 tabular-nums">
                    {selectedJob.id} · {selectedJob.executionTarget === 'discord-live' ? 'Discord Live' : 'Sandbox Engine'}
                  </p>
                </div>
                <span className={`text-xs font-semibold ${getStatusMeta(selectedJob.status).colorClass}`}>
                  {getStatusMeta(selectedJob.status).label}
                </span>
              </div>

              {/* Live Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#CBD5E1] truncate">{selectedJob.currentStep}</span>
                  <span className="font-mono font-semibold text-white tabular-nums shrink-0 mr-2">
                    {selectedJob.progress}% ({selectedJob.completedOperations}/{selectedJob.totalOperations})
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={selectedJob.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="نسبة تقدم بناء السيرفر"
                  className="h-2.5 w-full rounded-full bg-[#0E1117] border border-[#272E3F] overflow-hidden"
                >
                  <div
                    className={`h-full transition-all duration-200 ${
                      selectedJob.status === 'failed'
                        ? 'bg-[#DC2626]'
                        : selectedJob.status === 'completed'
                          ? 'bg-[#16A34A]'
                          : selectedJob.status === 'rolled_back'
                            ? 'bg-[#64748B]'
                            : 'bg-[#5865F2]'
                    }`}
                    style={{ width: `${selectedJob.progress}%` }}
                  />
                </div>
              </div>

              {/* Snapshot Controls */}
              {selectedJob.snapshot && (
                <div className="p-3.5 rounded-md bg-[#0E1117] border border-[#272E3F] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      نسخة احتياطية: <span className="font-mono">{selectedJob.snapshot.snapshotId}</span>
                    </p>
                    <p className="text-[11px] text-[#8B98B0] tabular-nums">
                      {selectedJob.snapshot.roles.length} رتب · {selectedJob.snapshot.channels.length} قنوات محفوظة قبل التنفيذ
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSnapshot((s) => !s)}
                      className="px-2.5 py-1.5 rounded bg-[#1A1F2B] hover:bg-[#232A3B] text-xs text-[#E6EDF3] transition-colors"
                    >
                      {showSnapshot ? 'إخفاء JSON' : 'معاينة Snapshot'}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSnapshot(selectedJob)}
                      aria-label="تحميل Snapshot JSON"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1A1F2B] hover:bg-[#232A3B] text-xs text-[#E6EDF3] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تحميل</span>
                    </button>
                  </div>
                </div>
              )}

              {showSnapshot && selectedJob.snapshot && (
                <pre
                  dir="ltr"
                  className="p-3 rounded-md bg-[#0B0E14] border border-[#272E3F] text-[11px] font-mono text-[#CBD5E1] overflow-x-auto max-h-56"
                >
                  {JSON.stringify(selectedJob.snapshot, null, 2)}
                </pre>
              )}

              {/* Rate-Limit Guard Step-by-Step Execution Log */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#94A3B8]">
                  سجل التنفيذ المتسلسل (Rate-Limit Guard)
                </h4>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#202636] border border-[#272E3F] rounded-md bg-[#0E1117]">
                  {selectedJob.logs.map((entry, idx) => (
                    <div key={`${entry.timestamp}-${idx}`} className="px-3 py-2 text-xs flex items-start gap-2.5">
                      <span className="mt-0.5 shrink-0">
                        {entry.level === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                        ) : entry.level === 'error' ? (
                          <XCircle className="w-3.5 h-3.5 text-[#EF4444]" aria-hidden="true" />
                        ) : entry.level === 'warn' ? (
                          <Clock className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                        ) : (
                          <Info className="w-3.5 h-3.5 text-[#60A5FA]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#E6EDF3]">{entry.step}</span>
                          {entry.rateLimitDelayMs !== undefined && (
                            <span dir="ltr" className="font-mono text-[11px] text-[#64748B] tabular-nums">
                              +{entry.rateLimitDelayMs}ms
                            </span>
                          )}
                        </div>
                        <p className="text-[#94A3B8] mt-0.5 leading-relaxed">{entry.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
