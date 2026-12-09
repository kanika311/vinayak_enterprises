'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Mail, Send, ExternalLink, FileText, Upload, Loader2, X, CheckCircle2 } from 'lucide-react';
import employeeApi, { empGet, empPost } from '@/lib/employee-api';
import { useEmployee } from '@/components/employee/employee-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { TaskRowRecord } from '@/types/employee';

interface CatalogueItem {
  _id: string;
  title: string;
  description?: string;
  category?: string;
  file?: { url: string; filename?: string };
}

const DEFAULT_SUBJECT = 'Product Catalogue & Bulk Quotation — Vinayak Enterprises (Ambala Cantt)';
const DEFAULT_BODY = `Dear {name},

Greetings from Vinayak Enterprises, Ambala Cantt!

Thank you for connecting with us. We are manufacturers & bulk suppliers of Anatomical Models, Microscopes, CPR Manikins, and Laboratory Equipment.

Please find attached our Product Catalogue & Pricing List PDF. Let us know your required quantities or tender list so we can share our best factory-direct GST quotation.

Warm regards,
Vinayak Enterprises
Ambala Cantt, Haryana | +91 94160-29492`;

const STORAGE_SUBJ_KEY = 've_email_subject';
const STORAGE_BODY_KEY = 've_email_body';

export function EmployeeEmailModal({
  open,
  onClose,
  lead,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  lead: TaskRowRecord | null;
  onSent?: () => void;
}) {
  const qc = useQueryClient();
  const { employee } = useEmployee();

  const [to, setTo] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [selectedCatalogueIds, setSelectedCatalogueIds] = useState<string[]>([]);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: catalogues = [] } = useQuery({
    queryKey: ['employee-catalogues'],
    queryFn: () => empGet<CatalogueItem[]>('/employee/catalogues'),
    enabled: open,
  });

  useEffect(() => {
    if (open && lead) {
      setTo(lead.email || '');
      setFromEmail(employee?.email || 'vinayakenterprises52@gmail.com');
      const savedSubj = localStorage.getItem(STORAGE_SUBJ_KEY) || DEFAULT_SUBJECT;
      const savedBody = localStorage.getItem(STORAGE_BODY_KEY) || DEFAULT_BODY;
      setSubject(savedSubj);
      setBody(savedBody.replace(/\{name\}/gi, lead.name || 'Sir/Madam'));
      setStatusMsg('');
      setErrorMsg('');
    }
  }, [open, lead, employee]);

  const sendMutation = useMutation({
    mutationFn: () =>
      empPost<{ sentViaSmtp: boolean; mailtoUrl: string; attachmentCount: number }>(
        '/employee/tasks/send-email',
        {
          rowId: lead?._id,
          to,
          fromEmail,
          subject,
          body,
          catalogueIds: selectedCatalogueIds,
        }
      ),
    onSuccess: (res) => {
      localStorage.setItem(STORAGE_SUBJ_KEY, subject);
      if (res.sentViaSmtp) {
        setStatusMsg(`Email sent directly with ${res.attachmentCount} PDF(s) attached!`);
        onSent?.();
        setTimeout(() => onClose(), 1400);
      } else {
        setStatusMsg('SMTP not configured on server — opening your Mail App...');
        window.location.href = res.mailtoUrl;
        onSent?.();
      }
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setErrorMsg(err?.response?.data?.message || 'Failed to send email');
    },
  });

  const handleUploadPdf = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', uploadTitle.trim() || file.name.replace(/\.pdf$/i, ''));
      const { data } = await employeeApi.post<{ data: CatalogueItem }>(
        '/employee/catalogues/upload',
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      await qc.invalidateQueries({ queryKey: ['employee-catalogues'] });
      if (data?.data?._id) {
        setSelectedCatalogueIds((prev) => [...prev, data.data._id]);
      }
      setUploadTitle('');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to upload PDF';
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenMailClient = () => {
    const selectedPdfs = catalogues.filter((c) => selectedCatalogueIds.includes(c._id));
    const linksText = selectedPdfs
      .map((c) => `• ${c.title}: ${c.file?.url || ''}`)
      .join('\n');
    const fullBody = linksText
      ? `${body.trim()}\n\nProduct Catalogues & Pricing List PDFs:\n${linksText}`
      : body.trim();
    const mailto = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(
      subject.trim()
    )}&body=${encodeURIComponent(fullBody)}`;
    window.location.href = mailto;
  };

  if (!open || !lead) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
            <Mail className="h-5 w-5 text-sky-600" />
            Send Email — {lead.name}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Label>To (Recipient Email) *</Label>
            <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <Label>From / Reply-To</Label>
            <Input type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} />
          </div>
        </div>

        <div>
          <Label>Subject *</Label>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <Label>Written Email Message *</Label>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(STORAGE_BODY_KEY, body);
                setStatusMsg('Email template saved as default!');
                setTimeout(() => setStatusMsg(''), 2000);
              }}
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Save as Default Template
            </button>
          </div>
          <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>

        {/* Catalogue / Pricing List PDFs */}
        <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-sky-600" />
              Attach Product Catalogue / Pricing List PDFs ({selectedCatalogueIds.length} selected)
            </p>
          </div>

          <div className="max-h-32 overflow-y-auto space-y-1.5">
            {catalogues.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No PDFs uploaded yet. Upload one below.</p>
            ) : (
              catalogues.map((cat) => {
                const checked = selectedCatalogueIds.includes(cat._id);
                return (
                  <label
                    key={cat._id}
                    className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer ${
                      checked ? 'bg-white border-sky-600 font-semibold' : 'bg-white/70 border-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedCatalogueIds((prev) =>
                            e.target.checked
                              ? [...prev, cat._id]
                              : prev.filter((id) => id !== cat._id)
                          )
                        }
                      />
                      <span>{cat.title}</span>
                    </span>
                    {cat.file?.url && (
                      <a
                        href={cat.file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-700 hover:underline text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Preview PDF
                      </a>
                    )}
                  </label>
                );
              })
            )}
          </div>

          {/* Inline Upload New PDF */}
          <div className="pt-2 border-t border-sky-200/70 flex flex-wrap items-center gap-2">
            <Input
              placeholder="New PDF title (e.g., 2026 Price List)"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              className="h-8 text-xs flex-1 bg-white"
            />
            <label className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md bg-white border border-sky-300 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>{uploading ? 'Uploading...' : 'Upload PDF'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                disabled={uploading}
                onChange={(e) => handleUploadPdf(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="outline" onClick={handleOpenMailClient} disabled={!to}>
            <ExternalLink className="h-4 w-4 mr-1.5" /> Open in Mail App
          </Button>
          <Button
            className="bg-sky-600 hover:bg-sky-700 text-white"
            disabled={!to || !subject || !body || sendMutation.isPending}
            onClick={() => sendMutation.mutate()}
          >
            {sendMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-1.5" />
            )}
            Send Email {selectedCatalogueIds.length > 0 ? `(+${selectedCatalogueIds.length} PDF)` : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}
