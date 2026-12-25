import { CheckCircle2, XCircle } from "lucide-react";
import type { ExecutionRequestResult } from "@/types";
import { MethodBadge } from "./MethodBadge";

/** The result of one request in a test run. */
export function RequestRow({ request }: { request: ExecutionRequestResult }) {
  const passed = request.status === "passed";
  return (
    <div className="rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/30">
      <div className="flex items-center gap-3">
        {passed ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-label="Passed" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0 text-rose-400" aria-label="Failed" />
        )}
        <MethodBadge method={request.method} />
        <div className="min-w-0">
          <p className="text-sm">{request.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{request.endpoint}</p>
        </div>
        <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
          {request.statusCode || "No answer"} · {request.responseTimeMs}ms
        </span>
      </div>
      {request.error && (
        <p className="mt-1.5 pl-7 font-mono text-xs text-rose-400">{request.error}</p>
      )}
    </div>
  );
}
