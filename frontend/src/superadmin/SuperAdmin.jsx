import { useEffect, useState } from 'react';
import { Building2, LogOut, Plus, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useAuth } from '@/useAuth';
import { DEMO_SUPER_ADMIN } from '@/demo';
import { StatCard } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function SuperAdmin() {
  const { isAuthed, login, logout } = useAuth('super_admin');
  return isAuthed ? <Dashboard onLogout={logout} /> : <Login onLogin={login} />;
}

function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function doLogin(user, pass) {
    setError('');
    try {
      const data = await api('/auth/super-admin/login', { method: 'POST', body: { username: user, password: pass } });
      onLogin({ token: data.token, role: 'super_admin' });
    } catch (err) {
      setError(err.message);
    }
  }

  function submit(e) {
    e.preventDefault();
    doLogin(username, password);
  }

  function useDemo() {
    setUsername(DEMO_SUPER_ADMIN.username);
    setPassword(DEMO_SUPER_ADMIN.password);
    doLogin(DEMO_SUPER_ADMIN.username, DEMO_SUPER_ADMIN.password);
  }

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" /> Super Admin
          </CardTitle>
          <CardDescription>Create and view organizations.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="u">Username</Label>
              <Input id="u" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p">Password</Label>
              <Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full">
              Log in
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={useDemo}>
              Log in as demo Super Admin
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Dashboard({ onLogout }) {
  const [orgs, setOrgs] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setOrgs(await api('/organizations'));
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  async function createOrg(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/organizations', { method: 'POST', section: 'super_admin', body: { name } });
      toast.success(`Organization "${name}" created`);
      setName('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Organizations</h2>
          <p className="text-sm text-muted-foreground">Every tenant in the system.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Log out
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard icon={Building2} label="Organizations" value={orgs.length} />
      </div>

      <Card>
        <CardContent className="p-4">
          <form onSubmit={createOrg} className="flex gap-2">
            <Input placeholder="New organization name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Button type="submit" disabled={busy}>
              <Plus className="mr-1 h-4 w-4" /> Create
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                  No organizations yet.
                </TableCell>
              </TableRow>
            ) : (
              orgs.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="text-muted-foreground tabular-nums">{o.id}</TableCell>
                  <TableCell className="font-medium">{o.name}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">{o.created_at}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
