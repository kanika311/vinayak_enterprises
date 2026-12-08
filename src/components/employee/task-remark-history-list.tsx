'use client';

import { MessageSquareText } from 'lucide-react';
import type { TaskRemarkItem } from '@/types/employee';

export function TaskRemarkHistoryList({ remarks }: { remarks?: TaskRemarkItem[] }) {
  if (!remarks || remarks.length === 0) {
    return (
      <div className="text-xs text-slate-400 italic py-3 text-center border border-dashed rounded-lg">
        No remarks recorded yet.
      </div>
    );
  }

  const ordered = [...remarks].reverse();

  return (
    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
      {ordered.map((r, idx) => (
        <div
          key={`${r.at}-${idx}`}
          className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <MessageSquareText className="h-3.5 w-3.5 text-sky-600" />
              {r.byName}
              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                {r.byRole}
              </span>
            </span>
            <span className="text-[11px] text-slate-400">
              {new Date(r.at).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </span>
          </div>
          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{r.text}</p>
        </div>
      ))}
    </div>
  );
}
