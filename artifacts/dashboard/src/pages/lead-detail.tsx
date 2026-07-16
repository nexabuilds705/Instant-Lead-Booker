import { useParams, Link } from 'wouter';
import { useGetLead, useGetLeadCalls, useUpdateLead, getGetLeadQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { LeadStatusBadge, CallStatusBadge } from '@/components/status-badge';
import { formatDate, formatDuration, formatCurrency } from '@/lib/utils';
import { ArrowLeft, User, Phone, Mail, Briefcase, Calendar, FileText, Clock, AlertCircle } from 'lucide-react';
import { useState, useRef, useEffect, Activity } from 'react';
import { toast } from 'sonner';

export default function LeadDetail() {
  const { id } = useParams();
  const leadId = Number(id);
  const queryClient = useQueryClient();
  
  const { data: lead, isLoading: leadLoading } = useGetLead(leadId, { query: { enabled: !!leadId, queryKey: getGetLeadQueryKey(leadId) } });
  const { data: calls, isLoading: callsLoading } = useGetLeadCalls(leadId, { query: { enabled: !!leadId } });
  
  const updateLead = useUpdateLead();
  
  const [notes, setNotes] = useState('');
  const initialized = useRef<number | null>(null);

  useEffect(() => {
    if (lead && initialized.current !== lead.id) {
      setNotes(lead.notes || '');
      initialized.current = lead.id;
    }
  }, [lead]);

  const handleStatusChange = (status: any) => {
    updateLead.mutate({ id: leadId, data: { status } }, {
      onSuccess: (updatedLead) => {
        queryClient.setQueryData(getGetLeadQueryKey(leadId), updatedLead);
        toast.success(`Status updated to ${status}`);
      },
      onError: () => {
        toast.error("Failed to update status");
      }
    });
  };

  const handleSaveNotes = () => {
    updateLead.mutate({ id: leadId, data: { notes } }, {
      onSuccess: (updatedLead) => {
        queryClient.setQueryData(getGetLeadQueryKey(leadId), updatedLead);
        toast.success("Notes saved successfully");
      },
      onError: () => {
        toast.error("Failed to save notes");
      }
    });
  };

  if (leadLoading) return <div className="p-8 space-y-6 max-w-6xl mx-auto animate-pulse">
    <div className="h-10 w-64 bg-muted rounded"></div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 h-[500px] bg-muted rounded-md border border-border"></div>
      <div className="h-[500px] bg-muted rounded-md border border-border"></div>
    </div>
  </div>;

  if (!lead) return <div className="p-8 text-center flex flex-col items-center justify-center h-[50vh]">
    <AlertCircle className="w-12 h-12 text-destructive mb-4" />
    <h2 className="text-xl font-bold">Lead not found</h2>
    <p className="text-muted-foreground mt-2 mb-6">The lead you're looking for doesn't exist or has been removed.</p>
    <Link href="/leads" className="text-primary hover:underline">Back to Pipeline</Link>
  </div>;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-4">
        <Link href="/leads" className="p-2 border border-border bg-card rounded-md hover:bg-muted transition-colors text-muted-foreground">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
              {lead.name}
              <LeadStatusBadge status={lead.status} />
            </h1>
            <p className="text-muted-foreground mt-1 flex items-center gap-2 font-mono text-sm">
              <Calendar className="w-4 h-4" /> Added {formatDate(lead.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-2 bg-card border border-border rounded-md p-1">
            <select 
              value={lead.status} 
              onChange={(e) => handleStatusChange(e.target.value)}
              className="bg-transparent pl-3 pr-8 py-1.5 text-sm font-medium focus:outline-none cursor-pointer"
            >
              <option value="new">New</option>
              <option value="calling">Calling</option>
              <option value="qualified">Qualified</option>
              <option value="unqualified">Unqualified</option>
              <option value="booked">Booked</option>
              <option value="lost">Lost</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg flex items-center gap-2 font-medium">
                <FileText className="w-5 h-5 text-muted-foreground" /> Lead Request
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <p className="text-foreground leading-relaxed bg-muted/10 p-5 rounded-md border border-border/50 text-sm">
                {lead.description || "No description provided."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg flex items-center gap-2 font-medium">
                <Phone className="w-5 h-5 text-muted-foreground" /> Call History
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border/50">
                {callsLoading ? (
                  <div className="p-8 text-center text-muted-foreground">Loading call history...</div>
                ) : calls?.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground bg-muted/5">No calls recorded yet.</div>
                ) : (
                  calls?.map(call => (
                    <div key={call.id} className="p-6 flex flex-col space-y-4 hover:bg-muted/5 transition-colors">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3">
                          <CallStatusBadge status={call.status} />
                          <span className="text-sm text-muted-foreground font-mono flex items-center gap-1.5">
                            <Clock className="w-3 h-3" /> {formatDuration(call.duration)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground font-mono">{formatDate(call.createdAt)}</div>
                      </div>
                      
                      {call.transcript && (
                        <div className="mt-2 bg-background border border-border rounded-md p-4 max-h-60 overflow-y-auto">
                          <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-3">Transcript</h4>
                          <pre className="text-sm font-sans text-foreground/90 whitespace-pre-wrap leading-relaxed">{call.transcript}</pre>
                        </div>
                      )}
                      {call.appointmentBooked && (
                        <div className="bg-success/10 border border-success/30 rounded-md p-3.5 flex items-center gap-3 text-success-foreground mt-2">
                          <div className="p-2 bg-success/20 rounded-full">
                            <Calendar className="w-4 h-4 text-success" />
                          </div>
                          <div>
                            <span className="text-sm font-bold block leading-none mb-1 text-success">Appointment Booked</span>
                            <span className="text-xs font-mono text-success/80">{formatDate(call.appointmentTime)}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg flex items-center gap-2 font-medium">
                <User className="w-5 h-5 text-muted-foreground" /> Contact Info
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted/50 rounded-md border border-border/50">
                  <Mail className="w-4 h-4 text-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Email</span>
                  <a href={`mailto:${lead.email}`} className="text-sm text-primary hover:underline">{lead.email}</a>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted/50 rounded-md border border-border/50">
                  <Phone className="w-4 h-4 text-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Phone</span>
                  <a href={`tel:${lead.phone}`} className="text-sm font-mono text-primary hover:underline">{lead.phone}</a>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted/50 rounded-md border border-border/50">
                  <Briefcase className="w-4 h-4 text-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Service</span>
                  <span className="text-sm text-foreground">{lead.serviceRequested}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4 border-b border-border/50">
              <CardTitle className="text-lg flex items-center gap-2 font-medium">
                <Activity className="w-5 h-5 text-muted-foreground" /> Qualification
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div>
                <div className="flex justify-between items-end mb-3">
                  <span className="text-sm font-medium text-muted-foreground">Lead Score</span>
                  <span className={`text-2xl leading-none font-bold font-mono ${lead.score >= 80 ? 'text-success' : lead.score >= 50 ? 'text-warning' : 'text-muted-foreground'}`}>{lead.score}<span className="text-sm text-muted-foreground">/100</span></span>
                </div>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div className={`h-full ${lead.score >= 80 ? 'bg-success' : lead.score >= 50 ? 'bg-warning' : 'bg-muted-foreground'}`} style={{ width: `${lead.score}%` }}></div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-border/50">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Urgency</span>
                  <span className={`text-[10px] font-bold tracking-wider text-foreground uppercase px-2 py-0.5 rounded border ${lead.urgency === 'high' ? 'bg-destructive/20 text-destructive border-destructive/30' : 'bg-muted/50 border-border/50'}`}>{lead.urgency}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Est. Value</span>
                  <span className="text-sm font-medium text-foreground font-mono">{formatCurrency(lead.estimatedValue)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Qualified</span>
                  <span className={`text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded border ${lead.qualified ? 'bg-success/20 text-success border-success/30' : 'bg-muted/50 text-muted-foreground border-border/50'}`}>
                    {lead.qualified ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4 border-b border-border/50 flex flex-row items-center justify-between">
              <CardTitle className="text-lg flex items-center gap-2 font-medium">
                <FileText className="w-5 h-5 text-muted-foreground" /> Notes
              </CardTitle>
              <button 
                onClick={handleSaveNotes}
                disabled={updateLead.isPending || notes === (lead.notes || '')}
                className="text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded hover:bg-primary/90 transition-colors disabled:opacity-50 font-medium"
              >
                {updateLead.isPending ? 'Saving...' : 'Save'}
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <textarea 
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Add notes about this lead..."
                className="w-full h-32 bg-background border border-border rounded-md p-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none font-sans"
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
