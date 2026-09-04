import { AlertTriangle, CheckCircle2, FileCheck2 } from 'lucide-react';
import Link from 'next/link';

import type { InboxItem } from '@/lib/inbox';

const KIND_ICON: Record<InboxItem['kind'], React.ComponentType<{ className?: string }>> = {
  WORK_ITEM: AlertTriangle,
  APPROVAL: FileCheck2,
  ESCALATION: AlertTriangle,
};

const KIND_LABEL: Record<InboxItem['kind'], string> = {
  WORK_ITEM: 'Work item',
  APPROVAL: 'Approval',
  ESCALATION: 'Escalation',
};

export function InboxList({ items }: { items: readonly InboxItem[] }) {
  if (items.length === 0) {
    return (
      <div className="shell-panel flex flex-col items-center gap-2 px-6 py-12 text-center">
        <CheckCircle2 className="size-6 text-emerald-600" />
        <p className="text-sm font-medium text-slate-900">Nothing needs your decision right now.</p>
        <p className="text-sm text-slate-500">
          Blocked or failed work assigned to you, pending approvals, and AI employee escalations
          all land here.
        </p>
      </div>
    );
  }

  return (
    <ul className="shell-panel divide-y divide-slate-200/70">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind];
        return (
          <li key={`${item.kind}:${item.id}`}>
            <Link
              href={item.url}
              className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50"
            >
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" />
                <div>
                  <p className="text-sm font-medium text-slate-950">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.detail}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                {KIND_LABEL[item.kind]}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
