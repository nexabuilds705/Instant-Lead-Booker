import { useState } from 'react';
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Copy, Check, RefreshCw, Zap, Globe, Code2,
  Terminal, Send, Loader2, CheckCircle2, AlertCircle, Link2,
} from 'lucide-react';

// ─── Copy button ──────────────────────────────────────────────────────────────

function CopyButton({ text, variant = 'ghost' }: { text: string; variant?: 'ghost' | 'solid' }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  if (variant === 'solid') {
    return (
      <button onClick={copy} type="button"
        className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider px-4 py-2 bg-white text-black hover:bg-neutral-200 transition-colors">
        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    );
  }
  return (
    <button onClick={copy} type="button"
      className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider px-3 py-1.5 border border-neutral-700 text-neutral-400 hover:text-white hover:border-neutral-500 transition-colors">
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

// ─── Code block ───────────────────────────────────────────────────────────────

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="relative group">
      <pre className="bg-[#0a0a0a] border border-neutral-800 p-4 text-xs text-neutral-300 font-mono overflow-x-auto leading-relaxed whitespace-pre">
        <code>{code.trim()}</code>
      </pre>
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <CopyButton text={code.trim()} />
      </div>
    </div>
  );
}

// ─── Field mapping table ──────────────────────────────────────────────────────

const FIELD_MAP = [
  { field: 'name',             accepted: 'name · fullName · full_name · first_name + last_name' },
  { field: 'phone',            accepted: 'phone · phoneNumber · phone_number · mobile · tel' },
  { field: 'email',            accepted: 'email · emailAddress · email_address' },
  { field: 'serviceRequested', accepted: 'service · serviceRequested · serviceType · subject · topic' },
  { field: 'description',      accepted: 'description · message · notes · comments · details' },
  { field: 'urgency',          accepted: '"high" / "urgent" / "medium" / "low" — maps to urgency level' },
];

// ─── Tabs ─────────────────────────────────────────────────────────────────────

type Tab = 'curl' | 'html' | 'js' | 'zapier';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'curl',   label: 'cURL',       icon: <Terminal className="w-3 h-3" /> },
  { id: 'html',   label: 'HTML Form',  icon: <Globe className="w-3 h-3" /> },
  { id: 'js',     label: 'JavaScript', icon: <Code2 className="w-3 h-3" /> },
  { id: 'zapier', label: 'Zapier',     icon: <Zap className="w-3 h-3" /> },
];

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Connect() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const queryClient    = useQueryClient();
  const [tab, setTab]  = useState<Tab>('curl');
  const [testing, setTesting]     = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);

  const webhookUrl = `${window.location.origin}/api/webhooks/lead`;
  const apiKey     = settings?.apiKey ?? '';

  function generateKey() {
    const key = Array.from(crypto.getRandomValues(new Uint8Array(24)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    updateSettings.mutate(
      { data: { apiKey: key } },
      {
        onSuccess: updated => {
          queryClient.setQueryData(getGetSettingsQueryKey(), updated);
          toast.success('New API key generated');
        },
        onError: () => toast.error('Failed to save key'),
      }
    );
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['X-Api-Key'] = apiKey;

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name:    'Test Lead',
          phone:   '+971500000000',
          email:   'test@example.com',
          service: 'Test from Connect page',
          message: 'Automated test submission — check Pipeline for this lead.',
          urgency: 'low',
        }),
      });

      if (res.ok) {
        setTestResult('success');
        toast.success('Test lead received — watch the Pipeline update live');
      } else {
        const body = await res.text();
        setTestResult('error');
        toast.error(`Webhook returned ${res.status}`, { description: body });
      }
    } catch (err) {
      setTestResult('error');
      toast.error('Request failed — is the API server running?');
    } finally {
      setTesting(false);
    }
  }

  const snippets: Record<Tab, string> = {
    curl: `curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json" \\${apiKey ? `\n  -H "X-Api-Key: ${apiKey}" \\` : ''}
  -d '{
    "name":    "Sarah Johnson",
    "phone":   "+971501234567",
    "email":   "sarah@example.com",
    "service": "AC Maintenance",
    "message": "Unit not cooling — urgent fix needed.",
    "urgency": "high"
  }'`,

    html: `<!-- Drop this form anywhere on your website -->
<form action="${webhookUrl}" method="POST"
      enctype="application/x-www-form-urlencoded">
${apiKey ? `  <input type="hidden" name="api_key" value="${apiKey}" />\n` : ''
}  <input type="text"  name="name"    placeholder="Full Name"    required />
  <input type="tel"   name="phone"   placeholder="Phone"        required />
  <input type="email" name="email"   placeholder="Email"                 />
  <input type="text"  name="subject" placeholder="Service needed"        />
  <textarea           name="message" placeholder="Describe your issue"   ></textarea>
  <button type="submit">Request Service</button>
</form>`,

    js: `// Works with any form library (React, Vue, vanilla JS…)
async function submitLead(formData) {
  const res = await fetch("${webhookUrl}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",${apiKey ? `\n      "X-Api-Key": "${apiKey}",` : ''}
    },
    body: JSON.stringify({
      name:    formData.name,
      phone:   formData.phone,
      email:   formData.email,
      service: formData.service,
      message: formData.message,
    }),
  });
  const { leadId } = await res.json();
  return leadId; // Lead is now in the pipeline
}`,

    zapier: `// Zapier — Webhooks by Zapier (Action: POST)
// URL:          ${webhookUrl}
// Payload Type: JSON${apiKey ? `\n// Headers:      X-Api-Key = ${apiKey}` : ''}
//
// Field mapping (left = your trigger field, right = our field):
//   Full Name      → name
//   Phone Number   → phone
//   Email Address  → email
//   Service Type   → service
//   Message/Notes  → message
//
// Supported triggers: Typeform, HubSpot, Webflow, JotForm,
// Gravity Forms, Tally, any form that has a Zapier integration.`,
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-8">

      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Link2 className="w-5 h-5 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Connect Your Form</h1>
        </div>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Point any website form at the webhook below. The moment a visitor submits,
          the lead appears on your Pipeline, gets scored by AI, and — if qualified — receives
          an outbound call automatically. No Typeform required.
        </p>
      </div>

      {/* How it works */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { step: '01', label: 'Form submitted',       desc: 'Visitor fills out your existing form' },
          { step: '02', label: 'Lead scored instantly', desc: 'AI qualifies & ranks within seconds' },
          { step: '03', label: 'Dashboard updates live',desc: 'Pipeline refreshes in real time' },
        ].map(s => (
          <div key={s.step} className="border border-border bg-card p-4">
            <div className="font-mono text-[10px] text-muted-foreground mb-2">{s.step}</div>
            <div className="text-sm font-semibold mb-1">{s.label}</div>
            <div className="text-xs text-muted-foreground">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Webhook URL */}
      <section className="border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" />
          <h2 className="font-semibold text-sm">Webhook URL</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Set this as the <code className="bg-muted px-1 py-0.5 text-xs rounded">action</code> on your HTML form,
          or send a <code className="bg-muted px-1 py-0.5 text-xs rounded">POST</code> request from any integration.
          Accepts <strong>JSON</strong> and <strong>form-encoded</strong> bodies.
        </p>
        <div className="flex items-center gap-2 bg-[#0a0a0a] border border-neutral-800 px-4 py-3">
          <code className="flex-1 text-xs font-mono text-green-400 break-all select-all">{webhookUrl}</code>
          <CopyButton text={webhookUrl} />
        </div>
      </section>

      {/* API Key */}
      <section className="border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm">🔑</span>
            <h2 className="font-semibold text-sm">API Key</h2>
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground border border-border px-1.5 py-0.5">Optional</span>
          </div>
          <button
            type="button"
            onClick={generateKey}
            disabled={updateSettings.isPending}
            className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 hover:border-neutral-500 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${updateSettings.isPending ? 'animate-spin' : ''}`} />
            {apiKey ? 'Regenerate' : 'Generate Key'}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          When set, all requests must include this key via <code className="bg-muted px-1 rounded">X-Api-Key</code> header
          or <code className="bg-muted px-1 rounded">?api_key=</code> query param. Requests with the wrong key are rejected with 401.
        </p>
        {apiKey ? (
          <div className="flex items-center gap-2 bg-[#0a0a0a] border border-neutral-800 px-4 py-3">
            <code className="flex-1 text-xs font-mono text-yellow-400 break-all tracking-wider select-all">{apiKey}</code>
            <CopyButton text={apiKey} />
          </div>
        ) : (
          <div className="flex items-center gap-3 text-xs text-muted-foreground border border-dashed border-neutral-700 px-4 py-3 rounded">
            <AlertCircle className="w-4 h-4 shrink-0 text-yellow-500" />
            No key set — the endpoint accepts all requests. Generate a key to secure it.
          </div>
        )}
      </section>

      {/* Field Mapping */}
      <section className="border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-primary" />
          <h2 className="font-semibold text-sm">Accepted Field Names</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          The webhook auto-maps common variants — you don't need to rename your form fields.
        </p>
        <div className="border border-neutral-800 divide-y divide-neutral-800 text-xs font-mono overflow-hidden">
          <div className="grid grid-cols-2 px-4 py-2 bg-neutral-900/50">
            <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Pipeline Field</span>
            <span className="text-neutral-500 uppercase tracking-wider text-[10px]">Accepted Names</span>
          </div>
          {FIELD_MAP.map(row => (
            <div key={row.field} className="grid grid-cols-2 px-4 py-2.5">
              <span className="text-green-400">{row.field}</span>
              <span className="text-neutral-400 leading-relaxed">{row.accepted}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Code snippets */}
      <section className="border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-primary" />
          <h2 className="font-semibold text-sm">Integration Examples</h2>
        </div>
        <div className="flex items-center gap-0 border-b border-neutral-800 -mx-6 px-6">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest px-4 py-2.5 border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-white text-white'
                  : 'border-transparent text-neutral-500 hover:text-neutral-300'
              }`}
            >
              {t.icon}{t.label}
            </button>
          ))}
        </div>
        <CodeBlock code={snippets[tab]} />
      </section>

      {/* Test */}
      <section className="border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Test Your Connection</h2>
          </div>
          {testResult === 'success' && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-green-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Connected — lead sent
            </div>
          )}
          {testResult === 'error' && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-red-400">
              <AlertCircle className="w-3.5 h-3.5" /> Request failed
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Fires a real test lead through the webhook. Watch the <strong>Pipeline</strong> page — the new
          entry will appear within a second as the SSE event arrives.
        </p>
        <button
          type="button"
          onClick={sendTest}
          disabled={testing}
          className="flex items-center gap-2 bg-white text-black px-5 py-2.5 text-xs font-mono uppercase tracking-widest hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {testing
            ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending…</>
            : <><Send className="w-3.5 h-3.5" /> Send Test Lead</>}
        </button>
      </section>

    </div>
  );
}
