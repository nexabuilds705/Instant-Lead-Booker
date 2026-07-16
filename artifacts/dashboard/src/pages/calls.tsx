import { useState } from 'react';
import { useListCalls } from '@workspace/api-client-react';
import { Card } from '@/components/ui/card';
import { CallStatusBadge } from '@/components/status-badge';
import { formatDate, formatDuration } from '@/lib/utils';
import { Link } from 'wouter';
import { Phone, Search, Calendar } from 'lucide-react';

export default function Calls() {
  const [searchTerm, setSearchTerm] = useState('');
  const { data: calls, isLoading } = useListCalls();

  const filteredCalls = calls?.filter(call => 
    call.leadName.toLowerCase().includes(searchTerm.toLowerCase()) || 
    call.leadPhone.includes(searchTerm)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Call Log</h1>
          <p className="text-muted-foreground mt-1">Monitor all AI agent communications.</p>
        </div>
      </div>

      <Card className="flex flex-col">
        <div className="p-4 border-b border-border bg-muted/10">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search by lead name or phone..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-background border border-border rounded-md pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground bg-muted/20 border-b border-border uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 font-medium">Lead</th>
                <th className="px-6 py-4 font-medium">Service</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Duration</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">Loading call log...</td></tr>
              ) : filteredCalls?.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">No calls found.</td></tr>
              ) : (
                filteredCalls?.map(call => (
                  <tr key={call.id} className="hover:bg-muted/10 transition-colors group">
                    <td className="px-6 py-4">
                      <Link href={`/leads/${call.leadId}`} className="font-medium text-foreground hover:text-primary transition-colors block">
                        {call.leadName}
                      </Link>
                      <span className="text-xs text-muted-foreground font-mono mt-1 block">{call.leadPhone}</span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">{call.leadService}</td>
                    <td className="px-6 py-4"><CallStatusBadge status={call.status} /></td>
                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground">{formatDuration(call.duration)}</td>
                    <td className="px-6 py-4 text-muted-foreground font-mono text-xs whitespace-nowrap">{formatDate(call.createdAt)}</td>
                    <td className="px-6 py-4 text-right">
                      {call.appointmentBooked ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-success/20 text-success border border-success/30 text-[10px] font-bold uppercase tracking-wider">
                          Booked
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </td>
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
