import { Button } from '@/components/ui/button';

// Clickable demo-account chips. Picking one logs in immediately.
export function DemoLogin({ accounts, onPick }) {
  return (
    <div className="mt-5 rounded-md border bg-muted/40 p-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Demo accounts — click to log in</p>
      <div className="flex flex-col gap-1.5">
        {accounts.map((a) => (
          <Button
            key={a.email}
            type="button"
            variant="outline"
            className="h-auto w-full justify-between px-3 py-2 text-left"
            onClick={() => onPick(a)}
          >
            <span className="font-mono text-xs">{a.email}</span>
            {a.note && <span className="ml-2 truncate text-[11px] font-normal text-muted-foreground">{a.note}</span>}
          </Button>
        ))}
      </div>
    </div>
  );
}
