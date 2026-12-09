'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  MessageCircle, Send, ExternalLink, RotateCcw, CheckCircle2, AlertTriangle, X,
  Download, Copy, Users, FileText,
} from 'lucide-react';
import { empGet } from '@/lib/employee-api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import type { TaskRowRecord } from '@/types/employee';

const DEFAULT_TEMPLATE =
  'Hello {name}, greetings from Vinayak Enterprises (Ambala Cantt). Thank you for your interest in our anatomical models & scientific laboratory equipment. How can we assist you with pricing or bulk supply?';

const PRESET_TEMPLATES = [
  {
    label: 'General Greeting',
    text: DEFAULT_TEMPLATE,
  },
  {
    label: 'Price & Bulk Quote',
    text: 'Hello {name}, Vinayak Enterprises (Ambala Cantt) offers factory-direct bulk pricing on anatomy models, microscopes & lab instruments. Share your requirement list for an instant GST quote.',
  },
  {
    label: 'Catalogue Follow-up',
    text: 'Hello {name}, greetings from Vinayak Enterprises! Please let us know which laboratory or anatomical models you are looking for so we can share our latest PDF catalogue & pricing.',
  },
];

const STORAGE_MSG_KEY = 've_wa_template';
const STORAGE_DIRECT_KEY = 've_wa_direct_open';

export function formatWhatsAppNumber(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildSafeWhatsAppUrl(phone: string, text: string): string | null {
  try {
    const url = new URL(`https://wa.me/${phone}`);
    if (text.trim()) {
      url.searchParams.set('text', text);
    }
    if (url.protocol === 'https:') return url.toString();
    return null;
  } catch {
    return null;
  }
}

export function getSavedWhatsAppPrefs() {
  if (typeof window === 'undefined') {
    return { template: DEFAULT_TEMPLATE, directOpen: false };
  }
  return {
    template: localStorage.getItem(STORAGE_MSG_KEY) ?? DEFAULT_TEMPLATE,
    directOpen: localStorage.getItem(STORAGE_DIRECT_KEY) === 'true',
  };
}

export function EmployeeWhatsAppModal({
  open,
  onClose,
  leads,
  batchFixedMessage,
  onMarkContacted,
}: {
  open: boolean;
  onClose: () => void;
  leads: TaskRowRecord[];
  batchFixedMessage?: string;
  onMarkContacted?: (rowIds: string[]) => Promise<void>;
}) {
  const [message, setMessage] = useState(DEFAULT_TEMPLATE);
  const [directOpen, setDirectOpen] = useState(false);
  const [autoContacted, setAutoContacted] = useState(true);
  const [queueIndex, setQueueIndex] = useState(0);
  const [copiedInfo, setCopiedInfo] = useState('');
  const [statusMap, setStatusMap] = useState<Record<string, 'pending' | 'sent' | 'blocked' | 'invalid'>>({});

  const { data: catalogues = [] } = useQuery({
    queryKey: ['employee-catalogues'],
    queryFn: () => empGet<{ _id: string; title: string; file?: { url: string } }[]>('/employee/catalogues'),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      const prefs = getSavedWhatsAppPrefs();
      setMessage(batchFixedMessage?.trim() ? batchFixedMessage : prefs.template);
      setDirectOpen(prefs.directOpen);
      setQueueIndex(0);
      const init: Record<string, 'pending' | 'sent' | 'blocked' | 'invalid'> = {};
      leads.forEach((l) => {
        const num = formatWhatsAppNumber(l.whatsapp || l.phone);
        init[l._id] = num ? 'pending' : 'invalid';
      });
      setStatusMap(init);
    }
  }, [open, leads, batchFixedMessage]);

  if (!open) return null;

  const savePrefs = (msg: string, direct: boolean) => {
    localStorage.setItem(STORAGE_MSG_KEY, msg);
    localStorage.setItem(STORAGE_DIRECT_KEY, String(direct));
  };

  const renderText = (lead: TaskRowRecord) =>
    message.replace(/\{name\}/gi, lead.name || 'Customer');

  const openLeadWhatsApp = async (lead: TaskRowRecord): Promise<'sent' | 'blocked' | 'invalid'> => {
    const num = formatWhatsAppNumber(lead.whatsapp || lead.phone);
    if (!num) {
      setStatusMap((prev) => ({ ...prev, [lead._id]: 'invalid' }));
      return 'invalid';
    }
    const url = buildSafeWhatsAppUrl(num, renderText(lead));
    if (!url) return 'invalid';

    const win = window.open(url, '_blank', 'noopener,noreferrer');
    const result: 'sent' | 'blocked' = win ? 'sent' : 'blocked';
    setStatusMap((prev) => ({ ...prev, [lead._id]: result }));

    if (result === 'sent' && autoContacted && onMarkContacted) {
      await onMarkContacted([lead._id]);
    }
    return result;
  };

  const handleSendNext = async () => {
    savePrefs(message, directOpen);
    const pendingLeads = leads.filter((l) => statusMap[l._id] === 'pending' || statusMap[l._id] === 'blocked');
    const target = pendingLeads[0] || leads[queueIndex];
    if (!target) return;
    await openLeadWhatsApp(target);
    setQueueIndex((i) => Math.min(leads.length - 1, i + 1));
  };

  const handleOpenBatch = async (limitCount: number) => {
    savePrefs(message, directOpen);
    const targets = leads
      .filter((l) => statusMap[l._id] === 'pending' || statusMap[l._id] === 'blocked')
      .slice(0, limitCount);

    const sentIds: string[] = [];
    for (const lead of targets) {
      const num = formatWhatsAppNumber(lead.whatsapp || lead.phone);
      if (!num) continue;
      const url = buildSafeWhatsAppUrl(num, renderText(lead));
      if (!url) continue;
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      setStatusMap((prev) => ({ ...prev, [lead._id]: win ? 'sent' : 'blocked' }));
      if (win) sentIds.push(lead._id);
    }

    if (sentIds.length > 0 && autoContacted && onMarkContacted) {
      await onMarkContacted(sentIds);
    }
  };

  const handleDownloadVcf = () => {
    const validLeads = leads
      .map((l) => ({ lead: l, num: formatWhatsAppNumber(l.whatsapp || l.phone) }))
      .filter((x): x is { lead: TaskRowRecord; num: string } => Boolean(x.num));

    if (!validLeads.length) return;

    const vcf = validLeads
      .map(({ lead, num }) => {
        const cleanName = (lead.name || `Lead ${lead.srNo}`).replace(/[\r\n;]/g, ' ');
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:VE - ${cleanName} (#${lead.srNo})`,
          `TEL;TYPE=CELL:+${num}`,
          lead.email ? `EMAIL:${lead.email}` : '',
          lead.city ? `ADR;TYPE=WORK:;;${lead.city};${lead.state || ''};;;` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\r\n');
      })
      .join('\r\n');

    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vinayak_leads_${validLeads.length}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyNumbers = async () => {
    const nums = leads
      .map((l) => formatWhatsAppNumber(l.whatsapp || l.phone))
      .filter(Boolean)
      .map((n) => `+${n}`);
    if (!nums.length) return;
    await navigator.clipboard.writeText(nums.join(', '));
    setCopiedInfo(`Copied ${nums.length} numbers!`);
    setTimeout(() => setCopiedInfo(''), 2500);
  };

  const previewLead = leads[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-emerald-600" />
            <h3 className="font-bold text-lg text-slate-900">
              {leads.length === 0
                ? 'Configure WhatsApp Message'
                : `WhatsApp Composer (${leads.length} ${leads.length === 1 ? 'Lead' : 'Leads'})`}
            </h3>
            {batchFixedMessage?.trim() && (
              <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">
                Admin Fixed Msg
              </Badge>
            )}
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Preset Selector */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_TEMPLATES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMessage(preset.text);
                savePrefs(preset.text, directOpen);
              }}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Message Template */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">
              Custom Message Template (supports {'{name}'})
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMessage('');
                  savePrefs('', directOpen);
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
              >
                Blank Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setMessage(DEFAULT_TEMPLATE);
                  savePrefs(DEFAULT_TEMPLATE, directOpen);
                }}
                className="text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" /> Reset Default
              </button>
            </div>
          </div>
          <Textarea
            rows={3}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              savePrefs(e.target.value, directOpen);
            }}
            placeholder="Write your custom WhatsApp message or leave blank..."
          />
          {catalogues.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <FileText className="h-3 w-3 text-sky-600" /> Insert Catalogue / Price PDF:
              </span>
              {catalogues.map((cat) => (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => {
                    if (!cat.file?.url) return;
                    const addition = `\n📄 ${cat.title}: ${cat.file.url}`;
                    const next = `${message.trim()}${addition}`;
                    setMessage(next);
                    savePrefs(next, directOpen);
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold"
                >
                  + {cat.title}
                </button>
              ))}
            </div>
          )}
          {previewLead && (
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-slate-700">
              <span className="font-bold text-emerald-800">Preview ({previewLead.name}):</span>{' '}
              {renderText(previewLead) || <em className="text-slate-400">Blank chat (no prefilled text)</em>}
            </div>
          )}
        </div>

        {/* Options */}
        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
          {leads.length === 1 && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={directOpen}
                onChange={(e) => {
                  setDirectOpen(e.target.checked);
                  savePrefs(message, e.target.checked);
                }}
              />
              Remember this message &amp; open WhatsApp directly next time
            </label>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoContacted}
              onChange={(e) => setAutoContacted(e.target.checked)}
            />
            Automatically mark opened &ldquo;New Lead&rdquo; rows as Contacted
          </label>
        </div>

        {/* Queue List for Bulk Send */}
        {leads.length > 1 && (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-sky-900">
                <p className="font-bold flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-sky-600" />
                  Want to send to all {leads.length} in 1 WhatsApp Group / Broadcast?
                </p>
                <p className="text-[11px] text-sky-700 mt-0.5">
                  Download the .vcf contacts file, import on phone, then create a WhatsApp Broadcast or Group in 1 tap.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                <Button type="button" size="sm" variant="outline" onClick={handleDownloadVcf} className="bg-white">
                  <Download className="h-3.5 w-3.5 mr-1" /> .VCF Contacts
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={handleCopyNumbers} className="bg-white">
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy Numbers
                </Button>
              </div>
            </div>
            {copiedInfo && (
              <p className="text-xs font-semibold text-emerald-700">{copiedInfo}</p>
            )}
            <div className="border rounded-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
            {leads.map((l) => {
              const st = statusMap[l._id] || 'pending';
              return (
                <div key={l._id} className="px-3 py-2 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{l.name}</p>
                    <p className="text-slate-500">{l.whatsapp || l.phone || 'No valid number'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {st === 'sent' && (
                      <Badge className="bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Sent ✓
                      </Badge>
                    )}
                    {st === 'blocked' && (
                      <Badge className="bg-amber-100 text-amber-800">
                        <AlertTriangle className="h-3 w-3 mr-1" /> Popup blocked
                      </Badge>
                    )}
                    {st === 'invalid' && <Badge variant="destructive">Invalid No.</Badge>}
                    {st === 'pending' && <Badge variant="outline">Pending</Badge>}
                    {st !== 'invalid' && (
                      <Button size="sm" variant="outline" onClick={() => openLeadWhatsApp(l)}>
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {leads.length === 0 ? (
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => {
                savePrefs(message, directOpen);
                onClose();
              }}
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save Template
            </Button>
          ) : leads.length === 1 ? (
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={async () => {
                savePrefs(message, directOpen);
                await openLeadWhatsApp(leads[0]);
                onClose();
              }}
            >
              <Send className="h-4 w-4 mr-1.5" /> Open WhatsApp
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => handleOpenBatch(5)}>
                Open Next 5 Tabs
              </Button>
              <Button variant="outline" onClick={() => handleOpenBatch(leads.length)}>
                Open All ({leads.length})
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={handleSendNext}
              >
                <Send className="h-4 w-4 mr-1.5" /> Send Next
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
