"use client";

import { GraduationCap, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { addPlatform, removePlatform, type PlatformSummary } from "@/app/settings/lti-actions";
import { Button, ConfirmDialog, Input, Label, toast } from "@/components/kit";
import { CopyBlock } from "./api-tokens-section";

/**
 * Settings › School platforms: the addresses to give a learning platform
 * (Canvas, Moodle, Blackboard, Brightspace) when adding Studiables as an
 * LTI 1.3 tool, and the platforms registered so far.
 */

const FIELDS = [
  { name: "name", label: "Name", placeholder: "Our school's Canvas", hint: "Only for you." },
  { name: "issuer", label: "Issuer (platform id)", placeholder: "https://canvas.instructure.com", hint: "" },
  { name: "clientId", label: "Client id", placeholder: "10000000000123", hint: "The platform shows it once Studiables is added." },
  { name: "authLoginUrl", label: "Authorization address", placeholder: "https://sso.canvaslms.com/api/lti/authorize_redirect", hint: "" },
  { name: "keysetUrl", label: "Public keyset address (JWKS)", placeholder: "https://sso.canvaslms.com/api/lti/security/jwks", hint: "" },
  {
    name: "deploymentIds",
    label: "Deployment ids (optional)",
    placeholder: "1:abc123, 2:def456",
    hint: "Leave empty to accept any deployment of this client.",
  },
] as const;

export function LtiSection({ initial, origin }: { initial: PlatformSummary[]; origin: string }) {
  const [platforms, setPlatforms] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<PlatformSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // A submit handler, not a form action: an action clears the fields, and a refused address shouldn't lose what was typed.
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const value = (k: string) => String(form.get(k) ?? "").trim();
      const res = await addPlatform({
        name: value("name"),
        issuer: value("issuer"),
        clientId: value("clientId"),
        authLoginUrl: value("authLoginUrl"),
        keysetUrl: value("keysetUrl"),
        deploymentIds: value("deploymentIds")
          .split(/[\s,]+/)
          .filter(Boolean),
      });
      if (!res.ok) return setError(res.error);
      setError(null);
      setPlatforms(res.platforms);
      setAdding(false);
      toast.success("Platform added");
    });
  };

  const remove = () =>
    start(async () => {
      if (!removing) return;
      const res = await removePlatform(removing.id);
      if (res.ok) setPlatforms(res.platforms);
      setRemoving(null);
    });

  return (
    <div className="grid gap-6" data-testid="lti-section">
      <p className="max-w-[44rem] leading-relaxed text-grey-500">
        Add Studiables to a course on Canvas, Moodle, Blackboard or Brightspace. Students open it from the course and each gets their own
        copy of your board; you can see all of them. In the platform, add an LTI 1.3 tool with these addresses, then register the platform
        here with what it gives you back.
      </p>
      <div className="grid gap-4 @[736px]:grid-cols-2">
        <CopyBlock label="Login (OpenID Connect initiation)" text={`${origin}/api/lti/login`} testId="lti-login-url" />
        <CopyBlock label="Launch and redirect address" text={`${origin}/api/lti/launch`} testId="lti-launch-url" />
        <CopyBlock label="Deep linking address" text={`${origin}/api/lti/launch`} />
        <CopyBlock label="Public keyset (JWKS)" text={`${origin}/api/lti/jwks`} testId="lti-jwks-url" />
      </div>

      {platforms.length > 0 && (
        <ul className="divide-y rounded-xl border" data-testid="lti-platforms">
          {platforms.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-bold">{p.name}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {p.issuer} · client {p.clientId}
                  {p.deployments ? ` · ${p.deployments} deployment${p.deployments === 1 ? "" : "s"}` : ""}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setRemoving(p)} aria-label={`Remove ${p.name}`}>
                <Trash2 /> Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={submit} className="grid gap-4 rounded-xl border p-4 @[736px]:grid-cols-2" data-testid="lti-form">
          {FIELDS.map((f) => (
            <div key={f.name} className="grid gap-1.5">
              <Label htmlFor={`lti-${f.name}`}>{f.label}</Label>
              <Input id={`lti-${f.name}`} name={f.name} placeholder={f.placeholder} required={f.name !== "deploymentIds"} />
              {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
            </div>
          ))}
          {error && (
            <p className="text-sm text-red @[736px]:col-span-2" role="alert" data-testid="lti-error">
              {error}
            </p>
          )}
          <div className="flex gap-2 @[736px]:col-span-2">
            <Button type="submit" disabled={pending} data-testid="lti-save">
              Add platform
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button variant="secondary" onClick={() => setAdding(true)} data-testid="lti-add-platform">
            <GraduationCap /> Add a platform
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove “${removing?.name ?? ""}”?`}
        description="Studiables stops opening from that platform's courses. Boards and students' copies stay in their accounts."
        confirmLabel="Remove platform"
        pending={pending && removing !== null}
        onConfirm={remove}
      />
    </div>
  );
}
