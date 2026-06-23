import { useEffect, useMemo, useState } from 'react';
import { Flag, LogOut, Plus, Search, Target, ToggleRight, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useAuth } from '@/useAuth';
import AuthForm from '@/components/AuthForm';
import { DEMO_ADMINS } from '@/demo';
import { StatCard } from '@/components/StatCard';
import { AuditFeed } from '@/admin/AuditFeed';
import TargetingDialog from '@/admin/TargetingDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function Admin() {
  const { session, isAuthed, login, logout } = useAuth('org_admin');
  if (!isAuthed) {
    return (
      <AuthForm
        role="org_admin"
        title="Org Admin"
        description="Sign up or log in to manage your organization's feature flags."
        demoAccounts={DEMO_ADMINS}
        onAuthed={login}
      />
    );
  }
  return <Dashboard session={session} onLogout={logout} />;
}

function Dashboard({ session, onLogout }) {
  const [flags, setFlags] = useState([]);
  const [userCount, setUserCount] = useState(0);
  const [audit, setAudit] = useState([]);
  const [query, setQuery] = useState('');
  const [newKey, setNewKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [targeting, setTargeting] = useState(null); // flag being targeted
  const [toDelete, setToDelete] = useState(null);

  async function refresh() {
    const [f, u, a] = await Promise.all([
      api('/flags', { section: 'org_admin' }),
      api('/users', { section: 'org_admin' }),
      api('/audit', { section: 'org_admin' }),
    ]);
    setFlags(f);
    setUserCount(u.length);
    setAudit(a);
  }
  useEffect(() => {
    refresh().catch((e) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(
    () => flags.filter((f) => f.key.toLowerCase().includes(query.toLowerCase())),
    [flags, query]
  );
  const enabledCount = flags.filter((f) => f.enabled).length;
  const overrideTotal = flags.reduce((n, f) => n + f.overrideCount, 0);

  async function createFlag(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/flags', { method: 'POST', section: 'org_admin', body: { key: newKey, enabled: false } });
      toast.success(`Flag "${newKey}" created`);
      setNewKey('');
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(flag) {
    try {
      await api(`/flags/${flag.id}`, { method: 'PATCH', section: 'org_admin', body: { enabled: !flag.enabled } });
      toast.success(`${flag.key} ${!flag.enabled ? 'enabled' : 'disabled'} for everyone`);
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function confirmDelete() {
    const flag = toDelete;
    setToDelete(null);
    try {
      await api(`/flags/${flag.id}`, { method: 'DELETE', section: 'org_admin' });
      toast.success(`Flag "${flag.key}" deleted`);
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Feature flags</h2>
          <p className="text-sm text-muted-foreground">{session?.email}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Log out
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Flag} label="Flags" value={flags.length} />
        <StatCard icon={ToggleRight} label="Enabled by default" value={enabledCount} />
        <StatCard icon={Target} label="User overrides" value={overrideTotal} />
        <StatCard icon={Users} label="Members" value={userCount} />
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <form onSubmit={createFlag} className="flex gap-2">
            <Input placeholder="new_feature_key" value={newKey} onChange={(e) => setNewKey(e.target.value)} required />
            <Button type="submit" disabled={busy}>
              <Plus className="mr-1 h-4 w-4" /> Create flag
            </Button>
          </form>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search flags…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Key</TableHead>
                <TableHead className="w-32">Default</TableHead>
                <TableHead className="w-28">Targeting</TableHead>
                <TableHead className="w-16 text-right">Delete</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    {flags.length === 0 ? 'No feature flags yet. Create one above.' : 'No flags match your search.'}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-mono text-sm">{f.key}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch checked={f.enabled} onCheckedChange={() => toggle(f)} />
                        <span className="text-xs text-muted-foreground">{f.enabled ? 'on' : 'off'}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" onClick={() => setTargeting(f)}>
                        <Target className="mr-1 h-3.5 w-3.5" />
                        {f.overrideCount > 0 ? (
                          <Badge variant="secondary" className="ml-1">
                            {f.overrideCount}
                          </Badge>
                        ) : (
                          'Target'
                        )}
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setToDelete(f)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>

        <AuditFeed entries={audit} />
      </div>

      {targeting && (
        <TargetingDialog
          flag={targeting}
          open={!!targeting}
          onOpenChange={(o) => !o && setTargeting(null)}
          onChanged={refresh}
        />
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this flag?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{toDelete?.key}</span> and all of its per-user targeting will be permanently
              removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
