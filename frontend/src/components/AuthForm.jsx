import { useEffect, useState } from 'react';
import { api } from '@/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DemoLogin } from '@/components/DemoLogin';
import { DEMO_PASSWORD } from '@/demo';

// Shared signup/login form used by both the Org Admin and End User sections.
// They differ only in the `role` requested on signup. Returns the full auth
// payload ({ token, role, orgId, email }) to onAuthed.
export default function AuthForm({ role, title, description, demoAccounts = [], onAuthed }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgId, setOrgId] = useState('');
  const [orgs, setOrgs] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/organizations')
      .then(setOrgs)
      .catch(() => setOrgs([]));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup' && !orgId) throw new Error('Please choose an organization');
      const body =
        mode === 'signup' ? { email, password, role, orgId: Number(orgId) } : { email, password };
      const data = await api(mode === 'signup' ? '/auth/signup' : '/auth/login', { method: 'POST', body });
      onAuthed(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // One-click demo login: fill the fields (so the user sees them) and log in.
  async function quickLogin(account) {
    setMode('login');
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError('');
    setBusy(true);
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email: account.email, password: DEMO_PASSWORD } });
      onAuthed(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={mode} onValueChange={setMode}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Log in</TabsTrigger>
              <TabsTrigger value="signup">Sign up</TabsTrigger>
            </TabsList>
          </Tabs>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'signup' ? 6 : undefined}
              />
            </div>
            {mode === 'signup' && (
              <div className="space-y-2">
                <Label>Organization</Label>
                <Select value={orgId} onValueChange={setOrgId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select an organization…" />
                  </SelectTrigger>
                  <SelectContent>
                    {orgs.map((o) => (
                      <SelectItem key={o.id} value={String(o.id)}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {orgs.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No organizations yet — ask a Super Admin to create one first.
                  </p>
                )}
              </div>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
            </Button>
          </form>

          {demoAccounts.length > 0 && <DemoLogin accounts={demoAccounts} onPick={quickLogin} />}
        </CardContent>
      </Card>
    </div>
  );
}
