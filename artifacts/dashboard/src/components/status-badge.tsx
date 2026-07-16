import { Badge } from "@/components/ui/badge";

export function LeadStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'new': return <Badge variant="secondary" className="bg-primary/20 text-primary border-primary/30">New</Badge>;
    case 'calling': return <Badge variant="warning">Calling</Badge>;
    case 'qualified': return <Badge variant="success">Qualified</Badge>;
    case 'unqualified': return <Badge variant="secondary">Unqualified</Badge>;
    case 'booked': return <Badge variant="success" className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">Booked</Badge>;
    case 'lost': return <Badge variant="destructive">Lost</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}

export function CallStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'in-progress':
    case 'ringing':
    case 'initiated': return <Badge variant="warning">{status}</Badge>;
    case 'completed': return <Badge variant="success">Completed</Badge>;
    case 'failed':
    case 'busy':
    case 'canceled':
    case 'no-answer': return <Badge variant="destructive">{status}</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}
