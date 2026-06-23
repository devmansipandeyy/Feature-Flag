import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

// Per-user targeting for one flag. Each org member gets a switch. A switch that
// differs from the flag default creates an override; matching the default again
// clears it (so "effective for this user" is always what you see).
export default function TargetingDialog({ flag, open, onOpenChange, onChanged }) {
  const [users, setUsers] = useState([]);
  const [overrides, setOverrides] = useState({}); // userId -> enabled
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [u, ov] = await Promise.all([
        api('/users', { section: 'org_admin' }),
        api(`/flags/${flag.id}/overrides`, { section: 'org_admin' }),
      ]);
      setUsers(u);
      setOverrides(Object.fromEntries(ov.map((o) => [o.userId, o.enabled])));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, flag.id]);

  // Effective state for a user = override if present, else the flag default.
  function effectiveFor(userId) {
    return userId in overrides ? overrides[userId] : flag.enabled;
  }
  function hasOverride(userId) {
    return userId in overrides;
  }

  async function setForUser(user, enabled) {
    try {
      if (enabled === flag.enabled) {
        // Back to the default → clear any override (ignore 404 if none existed).
        await api(`/flags/${flag.id}/overrides/${user.id}`, { method: 'DELETE', section: 'org_admin' }).catch(() => {});
        setOverrides((o) => {
          const next = { ...o };
          delete next[user.id];
          return next;
        });
      } else {
        await api(`/flags/${flag.id}/overrides/${user.id}`, {
          method: 'PUT',
          section: 'org_admin',
          body: { enabled },
        });
        setOverrides((o) => ({ ...o, [user.id]: enabled }));
      }
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{flag?.key}</DialogTitle>
          <DialogDescription>
            Default for everyone:{' '}
            <Badge variant={flag.enabled ? 'default' : 'secondary'}>
              {flag.enabled ? 'enabled' : 'disabled'}
            </Badge>
            . Toggle a user to target them individually.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] space-y-1 overflow-y-auto">
          {loading ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)
          ) : users.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No users in this organization yet.</p>
          ) : (
            users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-md border p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{u.email}</div>
                  <div className="text-xs text-muted-foreground">{u.role}</div>
                </div>
                <div className="flex items-center gap-3">
                  {hasOverride(u.id) ? (
                    <Badge variant="outline" className="text-xs">
                      override
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">default</span>
                  )}
                  <Switch checked={effectiveFor(u.id)} onCheckedChange={(v) => setForUser(u, v)} />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
