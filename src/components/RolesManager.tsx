import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DISCORD_V14_PERMISSIONS } from '../shared/discordPermissions';
import type { BlueprintRole, ServerBlueprint } from '../shared/types';

interface RolesManagerProps {
  blueprint: ServerBlueprint;
  onChange: (next: ServerBlueprint) => void;
}

const PERMISSION_GROUPS: Array<{ id: 'admin' | 'moderation' | 'text' | 'voice'; title: string }> = [
  { id: 'admin', title: 'صلاحيات الإدارة (Admin)' },
  { id: 'moderation', title: 'صلاحيات الإشراف (Moderation)' },
  { id: 'text', title: 'القنوات النصية (Text)' },
  { id: 'voice', title: 'القنوات الصوتية (Voice & Stage)' },
];

export function RolesManager({ blueprint, onChange }: RolesManagerProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(blueprint.roles[0]?.id ?? '');

  const activeRole =
    blueprint.roles.find((r) => r.id === selectedRoleId) ?? blueprint.roles[0] ?? null;

  const updateRole = (roleId: string, patch: Partial<BlueprintRole>) => {
    onChange({
      ...blueprint,
      roles: blueprint.roles.map((r) => (r.id === roleId ? { ...r, ...patch } : r)),
    });
  };

  const togglePermission = (role: BlueprintRole, permKey: string) => {
    const exists = role.permissions.includes(permKey);
    const nextPerms = exists
      ? role.permissions.filter((p) => p !== permKey)
      : [...role.permissions, permKey];
    updateRole(role.id, { permissions: nextPerms });
  };

  const handleAddRole = () => {
    const newId = `role-${Date.now().toString(36)}`;
    const newRole: BlueprintRole = {
      id: newId,
      name: 'رتبة جديدة',
      color: '#38BDF8',
      hoist: false,
      mentionable: false,
      permissions: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
      description: 'وصف مهام وصلاحيات الرتبة.',
    };
    onChange({
      ...blueprint,
      roles: [...blueprint.roles, newRole],
    });
    setSelectedRoleId(newId);
  };

  const handleDeleteRole = (roleId: string) => {
    if (blueprint.roles.length <= 1) return;
    const remaining = blueprint.roles.filter((r) => r.id !== roleId);
    onChange({ ...blueprint, roles: remaining });
    if (selectedRoleId === roleId) {
      setSelectedRoleId(remaining[0]?.id ?? '');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Roles List */}
      <div className="xl:col-span-4 border border-[#272E3F] rounded-lg bg-[#141821] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#272E3F] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">الرتب ({blueprint.roles.length})</h3>
            <p className="text-xs text-[#8B98B0]">مرتبة من الأعلى هرمياً إلى الأدنى</p>
          </div>
          <button
            type="button"
            onClick={handleAddRole}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#232A3B] hover:bg-[#2D364D] text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>إضافة رتبة</span>
          </button>
        </div>

        <div className="divide-y divide-[#272E3F]">
          {blueprint.roles.map((role, index) => {
            const isSelected = activeRole?.id === role.id;
            return (
              <div
                key={role.id}
                className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors ${
                  isSelected ? 'bg-[#1D2436]' : 'hover:bg-[#1A1F2B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className="flex-1 text-right flex items-center gap-3 min-w-0"
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/15"
                    style={{ backgroundColor: role.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{role.name}</p>
                    <p className="text-xs text-[#8B98B0] font-mono tabular-nums">
                      #{index + 1} · {role.color} · {role.permissions.length} صلاحية
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRole(role.id)}
                  disabled={blueprint.roles.length <= 1}
                  aria-label={`حذف رتبة ${role.name}`}
                  className="p-1.5 text-[#8B98B0] hover:text-[#EF4444] disabled:opacity-30 rounded transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Role Details & discord.js v14 Permissions Matrix */}
      <div className="xl:col-span-8 border border-[#272E3F] rounded-lg bg-[#141821] p-5">
        {!activeRole ? (
          <p className="text-sm text-[#94A3B8]">اختر رتبة من القائمة لتعديل خصائصها وصلاحياتها.</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <label htmlFor="role-name-input" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  اسم الرتبة
                </label>
                <input
                  id="role-name-input"
                  type="text"
                  value={activeRole.name}
                  onChange={(e) => updateRole(activeRole.id, { name: e.target.value })}
                  className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="role-color-input" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  اللون (Hex)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="role-color-input"
                    type="color"
                    value={activeRole.color}
                    onChange={(e) => updateRole(activeRole.id, { color: e.target.value.toUpperCase() })}
                    aria-label="اختيار لون الرتبة"
                    className="h-9 w-11 rounded bg-[#0E1117] border border-[#272E3F] cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={activeRole.color}
                    onChange={(e) => updateRole(activeRole.id, { color: e.target.value })}
                    aria-label="كود اللون Hex"
                    dir="ltr"
                    className="w-full px-2.5 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs font-mono text-white focus:outline-none focus:border-[#5865F2]"
                  />
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col justify-end gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeRole.hoist}
                    onChange={(e) => updateRole(activeRole.id, { hoist: e.target.checked })}
                    className="accent-[#5865F2] rounded"
                  />
                  <span>عرض منفصل (Hoist)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeRole.mentionable}
                    onChange={(e) => updateRole(activeRole.id, { mentionable: e.target.checked })}
                    className="accent-[#5865F2] rounded"
                  />
                  <span>قابل للمنشن</span>
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="role-desc-input" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                وصف دور الرتبة
              </label>
              <input
                id="role-desc-input"
                type="text"
                value={activeRole.description}
                onChange={(e) => updateRole(activeRole.id, { description: e.target.value })}
                className="w-full px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-sm text-white focus:outline-none focus:border-[#5865F2]"
              />
            </div>

            <div className="pt-4 border-t border-[#272E3F] space-y-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">
                  صلاحيات discord.js v14 (PermissionFlagsBits)
                </h4>
                <span className="text-xs text-[#8B98B0] font-mono tabular-nums">
                  {activeRole.permissions.length} محددة
                </span>
              </div>

              {PERMISSION_GROUPS.map((group) => {
                const perms = DISCORD_V14_PERMISSIONS.filter((p) => p.category === group.id);
                return (
                  <div key={group.id}>
                    <p className="text-xs font-semibold text-[#94A3B8] mb-2">{group.title}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {perms.map((perm) => {
                        const checked = activeRole.permissions.includes(perm.key);
                        return (
                          <label
                            key={perm.key}
                            className={`flex items-start gap-2.5 p-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#1D2436] border-[#5865F2]/60 text-white'
                                : 'bg-[#0E1117] border-[#272E3F] text-[#CBD5E1] hover:border-[#3A4560]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePermission(activeRole, perm.key)}
                              className="mt-0.5 accent-[#5865F2]"
                            />
                            <div className="min-w-0">
                              <span className="block font-medium">{perm.labelAr}</span>
                              <span className="block font-mono text-[11px] text-[#8B98B0]">
                                {perm.key}
                                {perm.dangerous ? ' · حساسة' : ''}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
