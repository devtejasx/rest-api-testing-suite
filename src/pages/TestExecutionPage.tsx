import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, FileText, Loader2, Lock, Play, RotateCcw, XCircle } from "lucide-react";
import {
  ChartSkeleton,
  EmptyState,
  ErrorState,
  PageHeader,
  RequestRow,
} from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCollections, useRunCollection } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/utils/format";
import type { ExecutionRecord } from "@/types";

export function TestExecutionPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { hasRole, isAuthenticated } = useAuth();
  const canRun = hasRole("ADMIN", "TESTER");
  const collections = useCollections();
  const run = useRunCollection();

  const requestedId = params.get("collection");
  const selected =
    collections.data?.find((c) => c.id === requestedId) ??
    collections.data?.find((c) => c.runnable);

  const select = (id: string) => {
    run.reset(); // clear the previous collection's results
    setParams({ collection: id }, { replace: true });
  };

  const header = (
    <PageHeader
      title="Test Execution"
      description="Run a collection against the live API and see the results."
    />
  );

  if (collections.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState onRetry={() => collections.refetch()} />
      </div>
    );
  }

  if (collections.isLoading) {
    return (
      <div className="space-y-6">
        {header}
        <ChartSkeleton />
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState title="Nothing to run" description="No collection has tests linked to it yet." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      {/* Run control */}
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
        <CardContent className="relative flex flex-col items-center gap-5 py-10 text-center">
          <div className="space-y-2">
            <p id="collection-label" className="text-sm text-muted-foreground">
              Collection
            </p>
            <Select value={selected.id} onValueChange={select} disabled={run.isPending}>
              <SelectTrigger className="w-72" aria-labelledby="collection-label">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {collections.data?.map((c) => (
                  <SelectItem key={c.id} value={c.id} disabled={!c.runnable}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {selected.runnable
                ? `${selected.requestCount} requests · ${selected.testCount} checks`
                : "This collection has no tests linked to it"}
            </p>
          </div>

          {canRun ? (
            <Button
              size="xl"
              className="min-w-[240px]"
              disabled={run.isPending || !selected.runnable}
              onClick={() => run.mutate(selected.id)}
            >
              {run.isPending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : run.data ? (
                <RotateCcw className="h-5 w-5" />
              ) : (
                <Play className="h-5 w-5" />
              )}
              {run.isPending ? "Running…" : run.data ? "Run Again" : "Run Collection"}
            </Button>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Lock className="h-4 w-4" />
                {isAuthenticated
                  ? "Your account can view results but not start runs."
                  : "Sign in as an Admin or Tester to run collections."}
              </p>
              {isAuthenticated ? (
                <Button onClick={() => navigate(paths.myApis)}>Check your own API</Button>
              ) : (
                <Button onClick={() => navigate(paths.login)}>Sign in</Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {run.isError && <ErrorState title="The run did not finish" description={run.error.message} />}
      {run.data && <RunResults execution={run.data} />}
    </div>
  );
}

function RunResults({ execution }: { execution: ExecutionRecord }) {
  const navigate = useNavigate();
  const passed = execution.status === "passed";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Requests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {execution.requests.map((req) => (
            <RequestRow key={req.id} request={req} />
          ))}
        </CardContent>
      </Card>

      <Card className="self-start lg:col-span-2">
        <CardHeader className="pb-3">
          <CardTitle
            className={cn(
              "flex items-center gap-2 text-base",
              passed ? "text-emerald-400" : "text-rose-400",
            )}
          >
            {passed ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {passed ? "All checks passed" : "Some checks failed"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Checks passed" value={execution.passed} className="text-emerald-400" />
            <Stat label="Checks failed" value={execution.failed} className="text-rose-400" />
            <Stat label="Requests" value={execution.requests.length} />
            <Stat label="Duration" value={formatDuration(execution.durationMs)} />
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => navigate(paths.executionDetail(execution.id))}
          >
            <FileText className="h-4 w-4" />
            Open saved execution
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-secondary/20 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-bold tabular-nums", className)}>{value}</p>
    </div>
  );
}
