import { Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const LABELS = {
  'flag.create': 'created',
  'flag.toggle': 'toggled',
  'flag.delete': 'deleted',
  'override.set': 'targeted',
  'override.clear': 'cleared targeting',
};

export function AuditFeed({ entries }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4" /> Recent activity
        </CardTitle>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ol className="space-y-3">
            {entries.map((e) => (
              <li key={e.id} className="flex items-start gap-3 text-sm">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                <div className="min-w-0">
                  <span className="font-medium">{e.actor}</span>{' '}
                  <span className="text-muted-foreground">{LABELS[e.action] || e.action}</span>{' '}
                  <span className="font-mono text-xs">{e.detail}</span>
                  <div className="text-xs text-muted-foreground tabular-nums">{e.created_at}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
