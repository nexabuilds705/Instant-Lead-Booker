import { useState } from 'react';
import { useLocation } from 'wouter';
import { useUpdateSettings, useGetSettings, getGetSettingsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  User, Mail, Phone, Home, Waves, Building2, Grid3x3,
  ChevronLeft, ChevronRight, Check, Shield
} from 'lucide-react';

// ---------- types ----------
type Industry = 'home_services' | 'pool_design' | 'real_estate' | 'other';
type Volume   = '1-20' | '21-100' | '101-300' | '300+';

interface WizardData {
  // Step 1
  clientName:  string;
  clientEmail: string;
  clientPhone: string;
  // Step 2
  industry:      Industry | '';
  monthlyVolume: Volume   | '';
  // Step 3
  crmSoftware:       string;
  leadScoringNotes:  string;
}

// ---------- helpers ----------
const INDUSTRY_OPTIONS: { id: Industry; label: string; sub: string; icon: React.ReactNode }[] = [
  { id: 'pool_design',    label: 'Pool Installation\n& Design',        sub: '',          icon: <Waves className="w-6 h-6" /> },
  { id: 'home_services',  label: 'Home\nServices',                      sub: '',          icon: <Home className="w-6 h-6" /> },
  { id: 'real_estate',    label: 'Real Estate\n& Brokerage',            sub: '',          icon: <Building2 className="w-6 h-6" /> },
  { id: 'other',          label: 'Other\nIndustry',                     sub: '',          icon: <Grid3x3 className="w-6 h-6" /> },
];

const VOLUME_OPTIONS: { id: Volume; label: string; sub: string }[] = [
  { id: '1-20',    label: '1 – 20\nleads/mo',    sub: 'Incidental flow' },
  { id: '21-100',  label: '21 – 100\nleads/mo',  sub: 'Steady flow'     },
  { id: '101-300', label: '101 – 300\nleads/mo', sub: 'High demand'     },
  { id: '300+',    label: '300+\nleads/mo',      sub: 'Overloaded'      },
];

const INDUSTRY_LABELS: Record<Industry, string> = {
  home_services: 'Home Services',
  pool_design:   'Pool Installation & Design',
  real_estate:   'Real Estate & Brokerage',
  other:         'Other Industry',
};

function generateSystemPrompt(
  agentName: string,
  businessName: string,
  industry: Industry | '',
  crmSoftware: string,
  leadScoringNotes: string,
): string {
  const crm  = crmSoftware      ? `\n\nCRM / Lead platform: ${crmSoftware}.`         : '';
  const flow = leadScoringNotes ? `\n\nScoring & workflow notes: ${leadScoringNotes}` : '';

  const base: Record<Industry, string> = {
    home_services: `You are ${agentName}, a professional AI intake specialist for ${businessName}, a home services company in the UAE. You handle enquiries for AC maintenance, deep cleaning, plumbing, electrical work, pest control, painting, and general home maintenance. Greet callers warmly, understand their service request, assess urgency and budget, and book appointments for qualified leads. Be concise and professional.`,
    pool_design:   `You are ${agentName}, a professional AI intake specialist for ${businessName}, specialising in pool installation, design, and maintenance in the UAE. Engage inbound enquiries, understand project scope and budget, qualify prospects based on feasibility, and schedule design consultations.`,
    real_estate:   `You are ${agentName}, a professional AI intake specialist for ${businessName}, a real estate and property brokerage in the UAE. Engage property enquiries, understand buyer, seller, or tenant requirements, qualify leads based on budget and timeline, and schedule property viewings or consultations.`,
    other:         `You are ${agentName}, a professional AI intake specialist for ${businessName}. Engage inbound enquiries professionally, understand callers' needs, qualify leads based on intent and budget, and schedule appropriate follow-up appointments.`,
  };

  return (base[industry as Industry] ?? base.other) + crm + flow;
}

// ---------- sub-components ----------
function CardTile({
  selected, onClick, children, className = '',
}: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'flex flex-col items-center justify-center gap-2 p-4 border text-center cursor-pointer transition-all duration-150 select-none',
        selected
          ? 'bg-white text-black border-white'
          : 'bg-transparent text-white border-neutral-600 hover:border-white',
        className,
      ].join(' ')}
    >
      {children}
    </button>
  );
}

function WizardInput({
  icon, type = 'text', placeholder, value, onChange, required,
}: {
  icon: React.ReactNode; type?: string; placeholder: string;
  value: string; onChange: (v: string) => void; required?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 border border-neutral-700 bg-[#181818] px-4 py-3 focus-within:border-neutral-400 transition-colors">
      <span className="text-neutral-500 shrink-0">{icon}</span>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        required={required}
        className="flex-1 bg-transparent text-white placeholder:text-neutral-600 text-sm outline-none"
      />
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500 mb-2">{children}</p>
  );
}

function BracketLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-400 mb-3">
      [ {children} ]
    </p>
  );
}

// ---------- steps ----------
function Step1({ data, onChange }: { data: WizardData; onChange: (patch: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <FieldLabel>Full Name of Registrant</FieldLabel>
        <WizardInput
          icon={<User className="w-4 h-4" />}
          placeholder="Jane Doe"
          value={data.clientName}
          onChange={v => onChange({ clientName: v })}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>Corporate Email Address</FieldLabel>
          <WizardInput
            icon={<Mail className="w-4 h-4" />}
            type="email"
            placeholder="jane@company.ae"
            value={data.clientEmail}
            onChange={v => onChange({ clientEmail: v })}
            required
          />
        </div>
        <div>
          <FieldLabel>Primary Voice / SMS Number</FieldLabel>
          <WizardInput
            icon={<Phone className="w-4 h-4" />}
            type="tel"
            placeholder="+971 50 000 0000"
            value={data.clientPhone}
            onChange={v => onChange({ clientPhone: v })}
            required
          />
        </div>
      </div>
    </div>
  );
}

function Step2({ data, onChange }: { data: WizardData; onChange: (patch: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-8">
      <div>
        <div className="grid grid-cols-4 gap-2">
          {INDUSTRY_OPTIONS.map(opt => (
            <CardTile
              key={opt.id}
              selected={data.industry === opt.id}
              onClick={() => onChange({ industry: opt.id })}
              className="min-h-[100px] text-xs"
            >
              <span className={data.industry === opt.id ? 'text-black' : 'text-neutral-300'}>
                {opt.icon}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wide leading-snug whitespace-pre-line">
                {opt.label}
              </span>
            </CardTile>
          ))}
        </div>
      </div>

      <div>
        <BracketLabel>Estimated Monthly Inbound Volume</BracketLabel>
        <div className="grid grid-cols-4 gap-2">
          {VOLUME_OPTIONS.map(opt => (
            <CardTile
              key={opt.id}
              selected={data.monthlyVolume === opt.id}
              onClick={() => onChange({ monthlyVolume: opt.id })}
              className="min-h-[90px] text-xs"
            >
              <span className="font-mono text-[11px] uppercase tracking-wide leading-snug whitespace-pre-line font-bold">
                {opt.label}
              </span>
              <span className={`text-[10px] ${data.monthlyVolume === opt.id ? 'text-neutral-700' : 'text-neutral-500'}`}>
                {opt.sub}
              </span>
            </CardTile>
          ))}
        </div>
      </div>
    </div>
  );
}

function Step3({ data, onChange }: { data: WizardData; onChange: (patch: Partial<WizardData>) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <FieldLabel>CRM / Lead Management Software (Optional)</FieldLabel>
        <input
          type="text"
          placeholder="e.g. ServiceTitan, HubSpot, Salesforce…"
          value={data.crmSoftware}
          onChange={e => onChange({ crmSoftware: e.target.value })}
          className="w-full bg-[#181818] border border-neutral-700 px-4 py-3 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-neutral-400 transition-colors"
        />
      </div>
      <div>
        <FieldLabel>Lead Scoring Process & Workflow Requirements (Optional)</FieldLabel>
        <textarea
          placeholder="e.g. Tell us how you score, route, or filter inbound leads so we can prepare specialised handling playbooks…"
          value={data.leadScoringNotes}
          onChange={e => onChange({ leadScoringNotes: e.target.value })}
          rows={5}
          className="w-full bg-[#181818] border border-neutral-700 px-4 py-3 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-neutral-400 transition-colors resize-none"
        />
      </div>
    </div>
  );
}

function Step4({ data }: { data: WizardData }) {
  return (
    <div className="py-6 flex flex-col items-center text-center space-y-6">
      <div className="w-16 h-16 border-2 border-white flex items-center justify-center">
        <Check className="w-8 h-8 text-white" />
      </div>
      <div>
        <h3 className="text-white font-mono text-xs uppercase tracking-[0.2em] mb-2">Registration Confirmed</h3>
        <p className="text-neutral-400 text-sm leading-relaxed max-w-xs">
          Your Lead Agent has been configured and is ready to process inbound enquiries for your {data.industry ? INDUSTRY_LABELS[data.industry as Industry] : 'business'} operation.
        </p>
      </div>
      <div className="w-full border border-neutral-800 divide-y divide-neutral-800 text-left text-xs font-mono">
        <div className="flex justify-between px-4 py-2">
          <span className="text-neutral-500 uppercase tracking-wider">Registrant</span>
          <span className="text-white">{data.clientName}</span>
        </div>
        <div className="flex justify-between px-4 py-2">
          <span className="text-neutral-500 uppercase tracking-wider">Industry</span>
          <span className="text-white">{data.industry ? INDUSTRY_LABELS[data.industry as Industry] : '—'}</span>
        </div>
        <div className="flex justify-between px-4 py-2">
          <span className="text-neutral-500 uppercase tracking-wider">Volume</span>
          <span className="text-white">{data.monthlyVolume || '—'} leads/mo</span>
        </div>
        <div className="flex justify-between px-4 py-2">
          <span className="text-neutral-500 uppercase tracking-wider">Status</span>
          <span className="text-green-400">ACTIVE</span>
        </div>
      </div>
    </div>
  );
}

// ---------- main wizard ----------
const STEP_TITLES = [
  { num: '01', title: '1. Registrant Particulars',        sub: 'Please introduce yourself and your firm.' },
  { num: '02', title: '2. Service Offerings & Scope',     sub: 'Select the primary category that applies to your business operations.' },
  { num: '03', title: '3. Special Instructions & Integrations', sub: 'Providing details about your current lead scoring workflow or CRM platforms will allow our engineering team to pre-configure integration hooks prior to our call, ensuring a highly productive meeting.' },
  { num: '04', title: '4. Confirmation',                  sub: 'Your Lead Agent is configured and ready.' },
];

export default function Onboarding() {
  const [step, setStep]   = useState(0);
  const [done, setDone]   = useState(false);
  const [, navigate]      = useLocation();
  const queryClient       = useQueryClient();
  const updateSettings    = useUpdateSettings();
  const { data: existing }= useGetSettings();

  const [data, setData] = useState<WizardData>({
    clientName:       '',
    clientEmail:      '',
    clientPhone:      '',
    industry:         '',
    monthlyVolume:    '',
    crmSoftware:      '',
    leadScoringNotes: '',
  });

  function patch(p: Partial<WizardData>) {
    setData(prev => ({ ...prev, ...p }));
  }

  function canContinue(): boolean {
    if (step === 0) return !!(data.clientName && data.clientEmail && data.clientPhone);
    if (step === 1) return !!(data.industry && data.monthlyVolume);
    return true;
  }

  async function handleSubmit() {
    const agentName    = existing?.agentName    ?? 'Alex';
    const businessName = data.clientName || existing?.businessName || 'My Business';
    const systemPrompt = generateSystemPrompt(
      agentName,
      businessName,
      data.industry as Industry,
      data.crmSoftware,
      data.leadScoringNotes,
    );

    updateSettings.mutate(
      {
        data: {
          businessName,
          agentName,
          systemPrompt,
          clientName:       data.clientName       || undefined,
          clientEmail:      data.clientEmail      || undefined,
          clientPhone:      data.clientPhone      || undefined,
          industry:         data.industry         || undefined,
          monthlyVolume:    data.monthlyVolume    || undefined,
          crmSoftware:      data.crmSoftware      || undefined,
          leadScoringNotes: data.leadScoringNotes || undefined,
          onboardingCompleted: true,
        },
      },
      {
        onSuccess: updated => {
          queryClient.setQueryData(getGetSettingsQueryKey(), updated);
          setStep(3);
          setDone(true);
          toast.success('Lead Agent configured successfully');
        },
        onError: () => {
          toast.error('Failed to save configuration. Please try again.');
        },
      },
    );
  }

  function handleNext() {
    if (step < 2) { setStep(s => s + 1); return; }
    if (step === 2) { handleSubmit(); }
  }

  const current = STEP_TITLES[step]!;
  const isPending = updateSettings.isPending;

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center">
      <div className="w-full max-w-[440px]">
        {/* Card */}
        <div className="bg-[#0e0e0e] border border-neutral-800 overflow-hidden">
          {/* Header bar */}
          <div className="flex items-center justify-between px-6 py-3 border-b border-neutral-800 bg-[#111]">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-neutral-500">
              Prototype Dispatcher
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-neutral-500">
              Step {String(step + 1).padStart(2, '0')} of 04
            </span>
          </div>

          {/* Body */}
          <div className="px-6 pt-8 pb-6">
            {/* Step heading */}
            <div className="mb-6 pb-5 border-b border-neutral-800">
              <h2
                className="text-white text-2xl font-bold leading-tight mb-2"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {current.title}
              </h2>
              <p className="text-neutral-500 text-xs leading-relaxed italic">{current.sub}</p>
            </div>

            {/* Step content */}
            {step === 0 && <Step1 data={data} onChange={patch} />}
            {step === 1 && <Step2 data={data} onChange={patch} />}
            {step === 2 && <Step3 data={data} onChange={patch} />}
            {step === 3 && <Step4 data={data} />}

            {/* Navigation */}
            <div className="flex items-center justify-between mt-8 pt-5 border-t border-neutral-800">
              {!done && step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep(s => s - 1)}
                  className="flex items-center gap-1 font-mono text-xs uppercase tracking-widest text-neutral-400 hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-3 h-3" /> Back
                </button>
              ) : (
                <span />
              )}

              {done ? (
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="flex items-center gap-2 bg-white text-black px-6 py-2.5 font-mono text-xs uppercase tracking-widest hover:bg-neutral-200 transition-colors"
                >
                  Go to Dashboard <ChevronRight className="w-3 h-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={!canContinue() || isPending}
                  className="flex items-center gap-2 bg-white text-black px-6 py-2.5 font-mono text-xs uppercase tracking-widest hover:bg-neutral-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isPending ? (
                    <>Processing…</>
                  ) : step === 2 ? (
                    <><Shield className="w-3 h-3" /> Secure Reservation</>
                  ) : (
                    <>Continue <ChevronRight className="w-3 h-3" /></>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-2 mt-4">
          {[0, 1, 2, 3].map(i => (
            <div
              key={i}
              className={`transition-all duration-300 ${
                i === step ? 'w-6 h-1.5 bg-white' : i < step ? 'w-1.5 h-1.5 bg-neutral-500 rounded-full' : 'w-1.5 h-1.5 bg-neutral-700 rounded-full'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
