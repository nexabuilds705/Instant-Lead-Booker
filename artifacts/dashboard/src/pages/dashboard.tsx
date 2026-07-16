import { useGetDashboardStats, useGetDashboardActivity, useListLeads } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Phone, CalendarCheck, Activity, ArrowUpRight } from 'lucide-react';
import { formatCurrency, formatDuration, formatDate } from '@/lib/utils';
import { LeadStatusBadge } from '@/components/status-badge';
import { Link } from 'wouter';

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: activity, isLoading: activityLoading } = useGetDashboardActivity({ limit: 10 });
  const { data: leads, isLoading: leadsLoading } = useListLeads({ limit: 5 });

  if (statsLoading || activityLoading || leadsLoading) {
    return <div className="space-y-6 animate-pulse">
      <div className="h-8 w-48 bg-muted rounded"></div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1,2,3,4].map(i => <div key={i} className="h-32 bg-muted rounded-md border border-border"></div>)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-96 bg-muted rounded-md border border-border"></div>
        <div className="h-96 bg-muted rounded-md border border-border"></div>
      </div>
    </div>;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Mission Control</h1>
        <p className="text-muted-foreground mt-1">Real-time overview of agent performance and lead pipeline.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard title="Total Leads" value={stats?.totalLeads ?? 0} icon={Users} trend="Active pipeline" />
        <StatCard title="Qualified" value={stats?.qualifiedLeads ?? 0} icon={Activity} highlight="primary" />
        <StatCard title="Booked" value={stats?.bookedAppointments ?? 0} icon={CalendarCheck} highlight="success" />
        <StatCard title="Calls Today" value={stats?.callsToday ?? 0} icon={Phone} subtitle={`Avg duration: ${formatDuration(stats?.avgCallDurationSeconds)}`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border/50">
            <CardTitle className="text-lg font-medium">Recent Leads</CardTitle>
            <Link href="/leads" className="text-sm text-primary hover:underline flex items-center gap-1 font-medium">
              View all <ArrowUpRight className="w-3 h-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0 flex-1">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-muted-foreground bg-muted/20 border-b border-border uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-medium">Name</th>
                    <th className="px-6 py-4 font-medium">Service</th>
                    <th className="px-6 py-4 font-medium">Score</th>
                    <th className="px-6 py-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {leads?.map(lead => (
                    <tr key={lead.id} className="hover:bg-muted/10 transition-colors group">
                      <td className="px-6 py-4 font-medium text-foreground">
                        <Link href={`/leads/${lead.id}`} className="hover:text-primary transition-colors block">
                          {lead.name}
                        </Link>
                        <span className="text-xs text-muted-foreground font-mono font-normal block mt-1">{lead.phone}</span>
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">{lead.serviceRequested}</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className={`font-mono text-xs font-bold ${lead.score >= 80 ? 'text-success' : lead.score >= 50 ? 'text-warning' : 'text-muted-foreground'}`}>
                            {lead.score}
                          </span>
                          <div className="w-16 h-1 bg-muted rounded-full overflow-hidden">
                            <div className={`h-full ${lead.score >= 80 ? 'bg-success' : lead.score >= 50 ? 'bg-warning' : 'bg-muted-foreground'}`} style={{ width: `${lead.score}%` }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right"><LeadStatusBadge status={lead.status} /></td>
                    </tr>
                  ))}
                  {(!leads || leads.length === 0) && (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center text-muted-foreground">No recent leads found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="pb-4 border-b border-border/50">
            <CardTitle className="text-lg font-medium">Live Activity</CardTitle>
          </CardHeader>
          <CardContent className="p-0 flex-1 overflow-y-auto h-[400px]">
            <div className="divide-y divide-border/50">
              {activity?.map(item => (
                <div key={item.id} className="p-4 hover:bg-muted/10 transition-colors">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-sm font-medium text-foreground">{item.title}</span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap ml-2 font-mono">{formatDate(item.createdAt)}</span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                </div>
              ))}
              {(!activity || activity.length === 0) && (
                <div className="p-12 text-center text-muted-foreground text-sm">No recent activity.</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, trend, subtitle, highlight }: any) {
  return (
    <Card className={`relative overflow-hidden ${highlight === 'success' ? 'border-success/30 bg-success/5' : highlight === 'primary' ? 'border-primary/30 bg-primary/5' : ''}`}>
      <CardContent className="p-6">
        <div className="flex justify-between items-start">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{title}</p>
            <p className={`text-4xl font-bold tracking-tight font-mono ${highlight === 'success' ? 'text-success' : highlight === 'primary' ? 'text-primary' : 'text-foreground'}`}>{value}</p>
          </div>
          <div className={`p-3 rounded-md border ${highlight === 'success' ? 'bg-success/10 text-success border-success/20' : highlight === 'primary' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted/50 text-muted-foreground border-border/50'}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
        {(trend || subtitle) && (
          <div className="mt-4 text-sm flex items-center gap-1.5">
            {trend && <span className="text-success font-medium flex items-center gap-1"><ArrowUpRight className="w-3 h-3" /> {trend}</span>}
            {subtitle && <span className="text-muted-foreground">{subtitle}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
