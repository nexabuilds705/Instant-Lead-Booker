import { useState } from 'react';
import { useListLeads } from '@workspace/api-client-react';
import { Card } from '@/components/ui/card';
import { LeadStatusBadge } from '@/components/status-badge';
import { formatDate } from '@/lib/utils';
import { Link } from 'wouter';
import { Search, Filter } from 'lucide-react';

export default function Leads() {
  const [searchTerm, setSearchTerm] = useState('');
  const { data: leads, isLoading } = useListLeads();

  const filteredLeads = leads?.filter(lead => 
    lead.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    lead.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    lead.phone.includes(searchTerm)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Lead Pipeline</h1>
          <p className="text-muted-foreground mt-1">Manage and track all inbound leads.</p>
        </div>
      </div>

      <Card className="flex flex-col">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-4 justify-between items-center bg-muted/10">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search leads by name, email, phone..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-background border border-border rounded-md pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-background border border-border rounded-md text-sm font-medium hover:bg-muted transition-colors">
            <Filter className="w-4 h-4" /> Filter
          </button>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground bg-muted/20 border-b border-border uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 font-medium">Lead</th>
                <th className="px-6 py-4 font-medium">Contact</th>
                <th className="px-6 py-4 font-medium">Service</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Score</th>
                <th className="px-6 py-4 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">Loading pipeline...</td></tr>
              ) : filteredLeads?.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">No leads found matching criteria.</td></tr>
              ) : (
                filteredLeads?.map(lead => (
                  <tr key={lead.id} className="hover:bg-muted/10 transition-colors group">
                    <td className="px-6 py-4">
                      <Link href={`/leads/${lead.id}`} className="font-medium text-foreground hover:text-primary transition-colors block">
                        {lead.name}
                      </Link>
                      <span className={`text-[10px] uppercase font-bold tracking-wider mt-1 block ${lead.urgency === 'high' ? 'text-destructive' : lead.urgency === 'medium' ? 'text-warning' : 'text-muted-foreground'}`}>{lead.urgency} urgency</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-foreground">{lead.email}</span>
                        <span className="text-muted-foreground font-mono text-xs">{lead.phone}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">{lead.serviceRequested}</td>
                    <td className="px-6 py-4"><LeadStatusBadge status={lead.status} /></td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-sm font-bold ${lead.score >= 80 ? 'text-success' : lead.score >= 50 ? 'text-warning' : 'text-muted-foreground'}`}>
                          {lead.score}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground font-mono text-xs whitespace-nowrap">{formatDate(lead.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
