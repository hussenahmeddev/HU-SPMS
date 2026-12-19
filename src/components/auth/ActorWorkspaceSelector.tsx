import React from 'react';
import {
  Briefcase,
  Building2,
  ClipboardCheck,
  Compass,
  Crown,
  FileSearch,
  GraduationCap,
  Loader2,
  LucideIcon,
  ShieldCheck,
} from 'lucide-react';
import { ROLE_LIST, RoleDefinition } from '@/constants/roles';
import { ENV } from '@/config/env';
import { ActorRole } from '@/types/domain';

const ROLE_ICON_MAP: Record<ActorRole, LucideIcon> = {
  SYSTEM_ADMIN: ShieldCheck,
  PRESIDENT: Crown,
  SPDO: Compass,
  DEAN: Building2,
  DEPARTMENT_HEAD: ClipboardCheck,
  DONOR_COORDINATOR: Briefcase,
  AUDITOR: FileSearch,
  STUDENT: GraduationCap,
};

interface ActorWorkspaceCardProps {
  roleDef: RoleDefinition;
  selected: boolean;
  disabled: boolean;
  onSelect: (role: ActorRole) => void;
}

export const ActorWorkspaceCard: React.FC<ActorWorkspaceCardProps> = ({
  roleDef,
  selected,
  disabled,
  onSelect,
}) => {
  const Icon = ROLE_ICON_MAP[roleDef.role];

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(roleDef.role)}
      aria-pressed={selected}
      className={`group flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all duration-200 ${
        selected
          ? 'border-[#075B91] bg-[#F3F7FA] ring-2 ring-[#116FA8]/20'
          : 'border-slate-200/90 bg-white hover:-translate-y-0.5 hover:border-[#116FA8]/70 hover:bg-[#F3F7FA]/60 hover:shadow-sm'
      } disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
          selected
            ? 'bg-[#075B91] text-white'
            : 'bg-[#F3F7FA] text-[#075B91] group-hover:bg-[#075B91] group-hover:text-white'
        }`}
      >
        {selected ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-bold text-[#0B3657]">{roleDef.label}</p>
        <p className="truncate text-[10px] text-[#64748B]">{roleDef.description}</p>
      </div>
    </button>
  );
};

interface ActorWorkspaceSelectorProps {
  busyRole: ActorRole | null;
  onSelectRole: (role: ActorRole) => void;
}

export const ActorWorkspaceSelector: React.FC<ActorWorkspaceSelectorProps> = ({
  busyRole,
  onSelectRole,
}) => {
  // Production builds with live backend auth disable development role switching
  if (!ENV.USE_MOCK_API) {
    return null;
  }

  return (
    <section aria-label="Eight Core Actor Workspaces" className="mt-4 border-t border-slate-100 pt-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#0B3657]">
          Eight Core Actor Workspaces
        </h2>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
          Dev Mock Adapter
        </span>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {ROLE_LIST.map((roleDef) => (
          <ActorWorkspaceCard
            key={roleDef.role}
            roleDef={roleDef}
            selected={busyRole === roleDef.role}
            disabled={busyRole !== null}
            onSelect={onSelectRole}
          />
        ))}
      </div>
    </section>
  );
};
