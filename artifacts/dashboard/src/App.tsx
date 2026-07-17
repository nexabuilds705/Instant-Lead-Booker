import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { Layout } from '@/components/layout';
import Dashboard from '@/pages/dashboard';
import Leads from '@/pages/leads';
import LeadDetail from '@/pages/lead-detail';
import Calls from '@/pages/calls';
import Settings from '@/pages/settings';
import Onboarding from '@/pages/onboarding';
import Connect from '@/pages/connect';
import { Toaster } from 'sonner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/leads" component={Leads} />
        <Route path="/leads/:id" component={LeadDetail} />
        <Route path="/calls" component={Calls} />
        <Route path="/connect" component={Connect} />
        <Route path="/onboard" component={Onboarding} />
        <Route path="/settings" component={Settings} />
        <Route>
          <div className="flex flex-col items-center justify-center h-[60vh]">
            <h1 className="text-6xl font-mono font-bold tracking-tight mb-4 text-muted">404</h1>
            <p className="text-muted-foreground">Route not found.</p>
          </div>
        </Route>
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Router />
      </WouterRouter>
      <Toaster theme="dark" position="top-right" />
    </QueryClientProvider>
  );
}

export default App;
