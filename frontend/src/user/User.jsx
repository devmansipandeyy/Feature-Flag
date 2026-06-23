import { useEffect, useState } from 'react';
import { Check, LogOut, Search, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useAuth } from '@/useAuth';
import AuthForm from '@/components/AuthForm';
import { DEMO_USERS } from '@/demo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export default function User() {
  const { session, isAuthed, login, logout } = useAuth('end_user');
  if (!isAuthed) {
    return (
      <AuthForm
        role="end_user"
        title="End User"
        description="Sign up or log in to see which features are enabled for you."
        demoAccounts={DEMO_USERS}
        onAuthed={login}
      />
    );
  }
  return <Dashboard session={session} onLogout={logout} />;
}

function Dashboard({ session, onLogout }) {
  const [features, setFeatures] = useState([]);
  const [key, setKey] = useState('');
  const [result, setResult] = useState(null);

  async function load() {
    setFeatures(await api('/flags/me', { section: 'end_user' }));
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  async function check(e) {
    e.preventDefault();
    setResult(null);
    try {
      const data = await api(`/flags/check?key=${encodeURIComponent(key)}`, { section: 'end_user' });
      setResult(data);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Your features</h2>
          <p className="text-sm text-muted-foreground">{session?.email}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Log out
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Check a specific feature</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={check} className="flex gap-2">
            <Input placeholder="feature_key" value={key} onChange={(e) => setKey(e.target.value)} required />
            <Button type="submit">
              <Search className="mr-1 h-4 w-4" /> Check
            </Button>
          </form>
          {result && (
            <div className="rounded-md border p-4">
              {!result.exists ? (
                <p className="text-sm">
                  <span className="font-mono">{result.key}</span> isn't defined for your organization — treated as{' '}
                  <strong>disabled</strong>.
                </p>
              ) : (
                <div className="flex items-center gap-2">
                  {result.enabled ? (
                    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                      <Check className="h-3.5 w-3.5" /> Enabled
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <X className="h-3.5 w-3.5" /> Disabled
                    </Badge>
                  )}
                  <span className="font-mono text-sm">{result.key}</span>
                  {result.source === 'override' && (
                    <Badge variant="outline" className="text-xs">
                      set just for you
                    </Badge>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4" /> Available to you
          </CardTitle>
        </CardHeader>
        <CardContent>
          {features.length === 0 ? (
            <p className="text-sm text-muted-foreground">No features defined for your organization yet.</p>
          ) : (
            <ul className="divide-y">
              {features.map((f) => (
                <li key={f.key} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm">{f.key}</span>
                    {f.source === 'override' && (
                      <Badge variant="outline" className="text-xs">
                        for you
                      </Badge>
                    )}
                  </div>
                  {f.enabled ? (
                    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                      <Check className="h-3.5 w-3.5" /> Enabled
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <X className="h-3.5 w-3.5" /> Disabled
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
