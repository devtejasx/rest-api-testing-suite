import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Info, Loader2, Play, Plug, Plus, RotateCcw, Trash2, TriangleAlert, X } from "lucide-react";
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  MethodBadge,
  PageHeader,
  RequestRow,
  useToast,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAddApi, useCheckApi, useDeleteApi, useMyApis } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import type { LoginState } from "@/pages/LoginPage";
import { paths } from "@/routes/paths";
import { IS_DEMO } from "@/utils/constants";
import { formatRelativeTime } from "@/utils/format";
import type { HttpMethod, NewUserApi, UserApi } from "@/types";

const MAX_FILE_BYTES = 900_000; // the server accepts requests up to 1 MB

export function MyApisPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const apis = useMyApis();
  const check = useCheckApi();

  const runCheck = (id: string) =>
    check.mutate(id, {
      onError: (err) =>
        toast({ title: "The check did not finish", description: err.message, variant: "error" }),
    });

  const header = (
    <PageHeader
      title="My APIs"
      description="Add your own API and check whether it works. Only you can see what you add."
    />
  );

  if (!isAuthenticated) {
    const state: LoginState = { signUp: true, returnTo: paths.myApis };
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={Plug}
          title="Check your own API"
          description="Create a free account, enter your API's address and see whether it works."
          action={{
            label: "Create an account or sign in",
            onClick: () => navigate(paths.login, { state }),
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      {IS_DEMO && user?.email.endsWith("@rats.dev") && (
        <Note icon={TriangleAlert} className="text-amber-400">
          This is a shared demo account, so everyone who uses it sees what you add. Create your own
          account to keep your APIs private.
        </Note>
      )}

      <AddApiForm checking={check.isPending} onAdded={(api) => runCheck(api.id)} />

      {apis.isError ? (
        <ErrorState onRetry={() => apis.refetch()} />
      ) : apis.isLoading ? (
        <CardGridSkeleton count={2} />
      ) : (
        <div className="space-y-4">
          {apis.data?.map((api) => (
            <ApiCard
              key={api.id}
              api={api}
              checking={check.isPending && check.variables === api.id}
              busy={check.isPending}
              onCheck={() => runCheck(api.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ----------------------------- adding an API ----------------------------- */

interface CheckRow {
  id: number;
  method: HttpMethod;
  path: string;
  expectStatus: string;
  body: string;
}

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const hasBody = (method: HttpMethod) => ["POST", "PUT", "PATCH"].includes(method);

const EMPTY = { url: "", name: "", headerName: "Authorization", headerValue: "" };

function AddApiForm({
  checking,
  onAdded,
}: {
  checking: boolean;
  onAdded: (api: UserApi) => void;
}) {
  const { toast } = useToast();
  const add = useAddApi();
  const [mode, setMode] = useState("address");
  const [fields, setFields] = useState(EMPTY);
  const [rows, setRows] = useState<CheckRow[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [formKey, setFormKey] = useState(0); // changing it clears the file input

  const set = (name: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields({ ...fields, [name]: e.target.value });
  const updateRow = (id: number, change: Partial<CheckRow>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));

  const fromFile = mode === "file";
  const changesData = fromFile || rows.some((row) => row.method !== "GET");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const input: NewUserApi = {
        url: fields.url,
        name: fields.name,
        header: fields.headerValue.trim()
          ? { name: fields.headerName, value: fields.headerValue }
          : undefined,
      };
      if (fromFile) {
        input.postman = await readJson(file);
      } else {
        input.checks = rows.map(({ method, path, expectStatus, body }) => ({
          method,
          path,
          expectStatus: expectStatus ? Number(expectStatus) : undefined,
          body: hasBody(method) ? body : undefined,
        }));
      }
      const api = await add.mutateAsync(input);
      setFields(EMPTY);
      setRows([]);
      setFile(null);
      setFormKey(formKey + 1);
      onAdded(api);
    } catch (err) {
      toast({
        title: "This API was not added",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "error",
        duration: 8000,
      });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Add an API</CardTitle>
      </CardHeader>
      <CardContent>
        <form key={formKey} onSubmit={submit} className="space-y-4">
          <Tabs value={mode} onValueChange={setMode}>
            <TabsList>
              <TabsTrigger value="address">Web address</TabsTrigger>
              <TabsTrigger value="file">Postman file</TabsTrigger>
            </TabsList>

            <TabsContent value="address" className="space-y-4">
              <Field
                id="api-url"
                label="API address"
                hint="This is all you need. The check passes if the address answers with a success code."
              >
                <Input
                  id="api-url"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={fields.url}
                  onChange={set("url")}
                  required
                  placeholder="https://api.example.com/users"
                />
              </Field>

              {rows.map((row, i) => (
                <CheckFields
                  key={row.id}
                  row={row}
                  number={i + 1}
                  onChange={(change) => updateRow(row.id, change)}
                  onRemove={() => setRows(rows.filter((r) => r.id !== row.id))}
                />
              ))}
              {rows.length < 20 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRows([
                      ...rows,
                      { id: Date.now(), method: "GET", path: "", expectStatus: "", body: "" },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" />
                  {rows.length ? "Add another request" : "Test specific requests (optional)"}
                </Button>
              )}
            </TabsContent>

            <TabsContent value="file" className="space-y-4">
              <Field
                id="api-file"
                label="Postman collection file"
                hint={
                  <>
                    In Postman, choose Export on a collection. Don't have one?{" "}
                    <a
                      href="/example.postman_collection.json"
                      download
                      className="text-primary hover:underline"
                    >
                      Download a small example
                    </a>
                    . Status codes and response times are checked; scripts are not run.
                  </>
                }
              >
                <Input
                  id="api-file"
                  type="file"
                  accept=".json,application/json"
                  required
                  className="h-auto py-2 file:mr-3 file:text-foreground"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </Field>
              <Field
                id="api-file-url"
                label="API address (optional)"
                hint="Replaces a variable such as {{baseUrl}} at the start of the file's addresses."
              >
                <Input
                  id="api-file-url"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={fields.url}
                  onChange={set("url")}
                  placeholder="https://api.example.com"
                />
              </Field>
            </TabsContent>
          </Tabs>

          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
              Name and API key (optional)
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <Field id="api-name" label="Name">
                <Input
                  id="api-name"
                  value={fields.name}
                  onChange={set("name")}
                  maxLength={80}
                  placeholder="My API"
                />
              </Field>
              <Field id="api-header" label="Key header">
                <Input
                  id="api-header"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={fields.headerName}
                  onChange={set("headerName")}
                />
              </Field>
              <Field id="api-key" label="Key" hint="Saved encrypted and sent only to this API.">
                <Input
                  id="api-key"
                  type="password"
                  autoComplete="off"
                  value={fields.headerValue}
                  onChange={set("headerValue")}
                  placeholder="Bearer your-key"
                />
              </Field>
            </div>
          </details>

          {changesData && (
            <Note icon={TriangleAlert}>
              Every request is really sent. POST, PUT, PATCH and DELETE can change data, so use a
              test server for those.
            </Note>
          )}

          <Button type="submit" disabled={add.isPending || checking}>
            {add.isPending || checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {checking ? "Checking…" : "Add and check"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function CheckFields({
  row,
  number,
  onChange,
  onRemove,
}: {
  row: CheckRow;
  number: number;
  onChange: (change: Partial<CheckRow>) => void;
  onRemove: () => void;
}) {
  return (
    <fieldset className="space-y-2 rounded-lg border border-border/60 p-3">
      <legend className="sr-only">Request {number}</legend>
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <Select value={row.method} onValueChange={(method) => onChange({ method: method as HttpMethod })}>
          <SelectTrigger className="w-28 shrink-0" aria-label="Method">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METHODS.map((method) => (
              <SelectItem key={method} value={method}>
                {method}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Path"
          autoCapitalize="none"
          spellCheck={false}
          value={row.path}
          onChange={(e) => onChange({ path: e.target.value })}
          placeholder="/path after the address"
          className="min-w-40 flex-1"
        />
        <Input
          aria-label="Expected status code"
          type="number"
          min={100}
          max={599}
          value={row.expectStatus}
          onChange={(e) => onChange({ expectStatus: e.target.value })}
          placeholder="Expect 200–299"
          className="w-44 shrink-0"
        />
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove request">
          <X className="h-4 w-4" />
        </Button>
      </div>
      {hasBody(row.method) && (
        <textarea
          aria-label="JSON body"
          rows={3}
          spellCheck={false}
          value={row.body}
          onChange={(e) => onChange({ body: e.target.value })}
          placeholder='JSON to send, for example {"name": "Asha"}'
          className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 font-mono text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      )}
    </fieldset>
  );
}

async function readJson(file: File | null): Promise<unknown> {
  if (!file) throw new Error("Choose a file first");
  if (file.size > MAX_FILE_BYTES) throw new Error("This file is too big. The limit is 900 KB.");
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("This file is not valid JSON");
  }
}

/* ------------------------------- one API --------------------------------- */

function verdict({ lastRun }: UserApi) {
  if (!lastRun) return { label: "Not checked yet", variant: "secondary" as const };
  if (lastRun.failed === 0) return { label: "Working", variant: "success" as const };
  if (lastRun.passed === 0) return { label: "Not working", variant: "destructive" as const };
  return { label: "Partly working", variant: "warning" as const };
}

function ApiCard({
  api,
  checking,
  busy,
  onCheck,
}: {
  api: UserApi;
  checking: boolean;
  busy: boolean;
  onCheck: () => void;
}) {
  const { toast } = useToast();
  const remove = useDeleteApi();
  const [confirming, setConfirming] = useState(false);
  const { label, variant } = verdict(api);
  const { lastRun } = api;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <span className="break-all">{api.name}</span>
              <Badge variant={checking ? "info" : variant}>{checking ? "Checking…" : label}</Badge>
            </CardTitle>
            <p className="break-all font-mono text-xs text-muted-foreground">{api.url}</p>
            {lastRun && (
              <p className="text-xs text-muted-foreground">
                {lastRun.passed} of {lastRun.passed + lastRun.failed} passed · checked{" "}
                {formatRelativeTime(lastRun.at)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {confirming ? (
              <>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(api.id, {
                      onError: (err) =>
                        toast({ title: "Not deleted", description: err.message, variant: "error" }),
                    })
                  }
                >
                  Delete for good
                </Button>
                {/* Sits where the bin was, so a double-click can't delete by accident. */}
                <Button
                  key="keep"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirming(false)}
                >
                  Keep
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" disabled={busy} onClick={onCheck}>
                  {checking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  {lastRun ? "Check again" : "Check"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={checking}
                  onClick={() => setConfirming(true)}
                  aria-label={`Delete ${api.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {lastRun
          ? lastRun.requests.map((request) => <RequestRow key={request.id} request={request} />)
          : api.checks.map((check, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                <MethodBadge method={check.method} />
                <span className="min-w-0 truncate">{check.name}</span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  expects {check.expected}
                </span>
              </div>
            ))}
        {api.notes.map((note) => (
          <Note key={note} icon={Info} className="px-3 pt-1">
            {note}
          </Note>
        ))}
      </CardContent>
    </Card>
  );
}

/* -------------------------------- shared --------------------------------- */

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Note({
  icon: Icon,
  className = "",
  children,
}: {
  icon: typeof Info;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p className={`flex items-start gap-2 text-xs text-muted-foreground ${className}`}>
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
