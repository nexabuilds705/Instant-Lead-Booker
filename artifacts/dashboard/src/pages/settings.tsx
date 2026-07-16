import { useEffect } from 'react';
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Settings as SettingsIcon, Save, Key, User, Bot, LayoutTemplate } from 'lucide-react';
import { toast } from 'sonner';

const settingsSchema = z.object({
  businessName: z.string().min(1, "Business name is required"),
  agentName: z.string().min(1, "Agent name is required"),
  agentVoiceId: z.string().min(1, "Voice ID is required"),
  systemPrompt: z.string().min(10, "System prompt must be descriptive"),
  calcomEventTypeId: z.string().optional(),
  sheetsSpreadsheetId: z.string().optional(),
});

export default function Settings() {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();

  const form = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      businessName: '',
      agentName: '',
      agentVoiceId: '',
      systemPrompt: '',
      calcomEventTypeId: '',
      sheetsSpreadsheetId: '',
    }
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        businessName: settings.businessName || '',
        agentName: settings.agentName || '',
        agentVoiceId: settings.agentVoiceId || '',
        systemPrompt: settings.systemPrompt || '',
        calcomEventTypeId: settings.calcomEventTypeId || '',
        sheetsSpreadsheetId: settings.sheetsSpreadsheetId || '',
      });
    }
  }, [settings, form]);

  const onSubmit = (data: any) => {
    updateSettings.mutate({ data }, {
      onSuccess: (updated) => {
        queryClient.setQueryData(getGetSettingsQueryKey(), updated);
        toast.success("Agent configuration updated successfully");
      },
      onError: () => {
        toast.error("Failed to save settings");
      }
    });
  };

  if (isLoading) return <div className="p-8 space-y-6 max-w-4xl mx-auto animate-pulse">
    <div className="h-10 w-64 bg-muted rounded"></div>
    <div className="h-[400px] bg-muted rounded-md border border-border"></div>
  </div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Agent Configuration</h1>
        <p className="text-muted-foreground mt-1">Configure AI agent identity, voice, and system integrations.</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader className="border-b border-border/50 pb-4 bg-muted/10">
            <CardTitle className="text-lg flex items-center gap-2 font-medium">
              <Bot className="w-5 h-5 text-primary" /> Agent Identity
            </CardTitle>
            <CardDescription>The core persona your agent will use on calls.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <User className="w-3 h-3" /> Business Name
                </label>
                <input 
                  {...form.register('businessName')}
                  className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                />
                {form.formState.errors.businessName && <p className="text-xs text-destructive">{form.formState.errors.businessName.message as string}</p>}
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Bot className="w-3 h-3" /> Agent Name
                </label>
                <input 
                  {...form.register('agentName')}
                  className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                />
                {form.formState.errors.agentName && <p className="text-xs text-destructive">{form.formState.errors.agentName.message as string}</p>}
              </div>
            </div>
            
            <div className="space-y-2 pt-4 border-t border-border/50">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Key className="w-3 h-3" /> ElevenLabs Voice ID
              </label>
              <input 
                {...form.register('agentVoiceId')}
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
              <p className="text-xs text-muted-foreground">The specific voice model from ElevenLabs to use for TTS.</p>
              {form.formState.errors.agentVoiceId && <p className="text-xs text-destructive">{form.formState.errors.agentVoiceId.message as string}</p>}
            </div>

            <div className="space-y-2 pt-4 border-t border-border/50">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <LayoutTemplate className="w-3 h-3" /> System Prompt
              </label>
              <textarea 
                {...form.register('systemPrompt')}
                className="w-full h-64 bg-background border border-border rounded-md px-3 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all font-mono leading-relaxed"
              />
              <p className="text-xs text-muted-foreground">The core instructions that dictate how the agent behaves, qualifies leads, and answers questions.</p>
              {form.formState.errors.systemPrompt && <p className="text-xs text-destructive">{form.formState.errors.systemPrompt.message as string}</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border/50 pb-4 bg-muted/10">
            <CardTitle className="text-lg flex items-center gap-2 font-medium">
              <SettingsIcon className="w-5 h-5 text-primary" /> Integrations
            </CardTitle>
            <CardDescription>Connect external services for booking and data storage.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Cal.com Event Type ID</label>
              <input 
                {...form.register('calcomEventTypeId')}
                placeholder="e.g. 123456"
                className="w-full md:w-1/2 bg-background border border-border rounded-md px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
            </div>
            <div className="space-y-2 pt-4 border-t border-border/50">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Google Sheets ID</label>
              <input 
                {...form.register('sheetsSpreadsheetId')}
                placeholder="e.g. 1BxiMVs0XRYFgwnLEUK..."
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end sticky bottom-6 z-10 bg-background/80 backdrop-blur p-4 border border-border rounded-lg shadow-lg">
          <button 
            type="submit" 
            disabled={updateSettings.isPending}
            className="flex items-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 px-8 py-2.5 rounded-md font-medium transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {updateSettings.isPending ? 'Saving...' : 'Deploy Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
