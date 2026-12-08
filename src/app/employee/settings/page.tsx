'use client';

import { useState, useEffect } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { EmployeePermissionGuard, useEmployee } from '@/components/employee/employee-context';
import { getSavedWhatsAppPrefs } from '@/components/employee/employee-whatsapp-modal';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

export default function EmployeeSettingsPage() {
  const { darkMode, toggleDarkMode } = useEmployee();
  const [template, setTemplate] = useState('');
  const [directOpen, setDirectOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const prefs = getSavedWhatsAppPrefs();
    setTemplate(prefs.template);
    setDirectOpen(prefs.directOpen);
  }, []);

  const handleSave = () => {
    localStorage.setItem('ve_wa_template', template);
    localStorage.setItem('ve_wa_direct_open', String(directOpen));
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <EmployeePermissionGuard module="settings">
      <div className="max-w-2xl space-y-6">
        <h1 className="text-xl font-extrabold text-slate-900">Employee Portal Preferences</h1>

        <div className="bg-white rounded-2xl border border-sky-200 p-6 space-y-4">
          <div>
            <Label>Default WhatsApp Message Template (supports {'{name}'})</Label>
            <Textarea
              rows={4}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="mt-1.5"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={directOpen}
              onChange={(e) => setDirectOpen(e.target.checked)}
            />
            Open WhatsApp directly on single-row click without confirmation modal
          </label>

          <div className="flex items-center justify-between pt-3 border-t">
            <Button variant="outline" onClick={toggleDarkMode}>
              Theme: {darkMode ? 'Dark Mode' : 'Light Sky Mode'}
            </Button>
            <Button onClick={handleSave} className="bg-sky-600 hover:bg-sky-700 text-white">
              <Save className="h-4 w-4 mr-1.5" /> Save Preferences
            </Button>
          </div>

          {saved && (
            <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Preferences saved!
            </p>
          )}
        </div>
      </div>
    </EmployeePermissionGuard>
  );
}
