"use client";

import Link from "next/link";
import { useState } from "react";
import { Plane, ShieldCheck, UserRound } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  LinkCard,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  Toggle,
  useResource,
} from "@/components/saude/ui";
import { PRO_CATEGORIES, SHARE_CATEGORY_LABEL, type ShareCategory } from "@/modules/saude/contracts";
import type { TeamMember } from "@/modules/saude/service";

interface Team {
  members: TeamMember[];
  unavailableRoles: string[];
  history: Array<{ id: string; action: string; categories: string[]; granteeUserId: string; createdAt: string }>;
}

const ACTION_LABEL: Record<string, string> = {
  GRANTED: "Autorização concedida",
  UPDATED: "Autorização alterada",
  REVOKED: "Autorização revogada",
};

export default function EquipePage() {
  const team = useResource<Team>("equipe");

  return (
    <SaudeShell title="Minha equipe" subtitle="Profissionais e permissões" active="perfil">
      <MascotCard title="Você decide o que compartilhar" text="Nada é compartilhado sem sua autorização." />

      <LinkCard href="/app/saude/viagem" icon={<Plane className="h-6 w-6" />} title="Modo viagem" subtitle="Planejamento e checklist" />

      {team.loading && !team.data ? (
        <LoadingState />
      ) : team.error ? (
        <ErrorState error={team.error} onRetry={team.reload} />
      ) : (
        <>
          <SectionTitle>Profissionais vinculados</SectionTitle>
          {team.data!.members.length === 0 ? (
            <Notice>
              Você ainda não tem personal ou nutricionista vinculado.{" "}
              <Link href="/profissionais" className="font-semibold text-[#CDEF7F]">
                Encontrar profissionais
              </Link>
            </Notice>
          ) : (
            team.data!.members.map((m) => (
              <MemberCard key={`${m.targetType}-${m.targetId}`} member={m} onSaved={team.reload} />
            ))
          )}

          <SectionTitle>Médicos, assessores e familiares</SectionTitle>
          <CareLinks />
          <Card className="flex items-start gap-3">
            <UserRound className="h-5 w-5 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
            <p className="text-[12px] text-[#A7ADA7]">
              Profissionais só aparecem depois que a plataforma confere o registro. Clínicas acessam apenas pelos profissionais que você autorizar.
            </p>
          </Card>

          <SectionTitle>Histórico de compartilhamento</SectionTitle>
          {team.data!.history.length === 0 ? (
            <Notice>Nenhuma autorização registrada.</Notice>
          ) : (
            <ul className="space-y-2">
              {team.data!.history.map((h) => {
                const member = team.data!.members.find((m) => `${m.targetType}:${m.targetId}` === h.granteeUserId);
                return (
                  <li key={h.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 text-[13px] text-[#A7ADA7]">
                    <span className="block font-semibold text-[#F3F5F1]">
                      {ACTION_LABEL[h.action] ?? h.action} · {member?.name ?? "Profissional"}
                    </span>
                    {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(h.createdAt))}
                    {h.categories.length > 0 &&
                      ` · ${h.categories.map((c) => SHARE_CATEGORY_LABEL[c as ShareCategory] ?? c).join(", ")}`}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <DisclaimerFooter>Você pode revogar qualquer autorização a qualquer momento.</DisclaimerFooter>
    </SaudeShell>
  );
}

function MemberCard({ member, onSaved }: { member: TeamMember; onSaved: () => void }) {
  const [cats, setCats] = useState<ShareCategory[]>(member.granted);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const dirty = cats.slice().sort().join() !== member.granted.slice().sort().join();

  async function save(next: ShareCategory[]) {
    setSaving(true);
    setMsg(null);
    try {
      await api("equipe", {
        method: "POST",
        json: { targetType: member.targetType, targetId: member.targetId, categories: next },
      });
      setMsg({ tone: "success", text: next.length ? "Autorização salva." : "Compartilhamento revogado." });
      onSaved();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#CDEF7F]/10 text-[#CDEF7F]">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="break-words text-[17px] font-bold text-[#F3F5F1]">{member.name}</p>
          <p className="text-[13px] text-[#A7ADA7]">{member.roleLabel}</p>
        </div>
      </div>
      <div className="divide-y divide-[#2C322E]">
        {member.options.map((c) => (
          <Toggle
            key={c}
            label={SHARE_CATEGORY_LABEL[c]}
            checked={cats.includes(c)}
            onChange={(on) => setCats((s) => (on ? [...s, c] : s.filter((x) => x !== c)))}
          />
        ))}
      </div>
      <p className="text-[12px] text-[#A7ADA7]">
        Ao salvar, você autoriza explicitamente o acesso às categorias marcadas. Composição corporal inclui o peso.
      </p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={() => save(cats)} loading={saving} disabled={!dirty}>
        Salvar autorização
      </PrimaryButton>
      {member.granted.length > 0 && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm(`Revogar todo o compartilhamento com ${member.name}?`)) {
              setCats([]);
              void save([]);
            }
          }}
          className="min-h-[44px] w-full text-[15px] font-semibold text-red-300"
        >
          Revogar tudo
        </button>
      )}
    </Card>
  );
}

interface CareLink {
  id: string;
  role: string;
  roleLabel: string;
  professionalName: string;
  status: string;
  categories: string[];
  allowedCategories: string[];
  message: string | null;
}

function CareLinks() {
  const links = useResource<{ items: CareLink[] }>("vinculos");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("DOCTOR");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  async function invite() {
    setMsg(null);
    try {
      await api("vinculos-convite", { method: "POST", json: { email, role, categories: [] } });
      setMsg({ tone: "success", text: "Vínculo criado sem nenhuma categoria. Marque o que deseja compartilhar." });
      setEmail("");
      void links.reload();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Erro." });
    }
  }
  return (
    <div className="space-y-3">
      {links.loading && !links.data ? (
        <LoadingState />
      ) : links.error ? (
        <ErrorState error={links.error} onRetry={links.reload} />
      ) : links.data!.items.length === 0 ? (
        <Notice>Nenhum médico, assessor ou familiar vinculado.</Notice>
      ) : (
        links.data!.items.map((l) => <CareLinkCard key={l.id} link={l} onChanged={links.reload} />)
      )}
      <Card className="space-y-3">
        <p className="text-[16px] font-bold text-[#F3F5F1]">Adicionar pelo e-mail da conta</p>
        <label className="block space-y-1.5">
          <span className="text-[14px] font-semibold text-[#A7ADA7]">Perfil</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#2C322E] bg-[#101211] px-3.5 text-[16px] text-[#F3F5F1]"
          >
            <option value="DOCTOR">Médico</option>
            <option value="RUNNING_COACH">Assessor de corrida</option>
            <option value="HEALTH_PRO">Profissional de saúde</option>
            <option value="FAMILY">Familiar autorizado</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-[14px] font-semibold text-[#A7ADA7]">E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#2C322E] bg-[#101211] px-3.5 text-[16px] text-[#F3F5F1]"
          />
        </label>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <PrimaryButton onClick={invite} disabled={!email}>
          Adicionar
        </PrimaryButton>
      </Card>
    </div>
  );
}

function CareLinkCard({ link, onChanged }: { link: CareLink; onChanged: () => void }) {
  const [cats, setCats] = useState<string[]>(link.categories);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function act(action: "ACCEPT" | "DECLINE" | "UPDATE" | "REVOKE") {
    if ((action === "REVOKE" || action === "DECLINE") && !window.confirm(`Encerrar o acesso de ${link.professionalName}?`)) return;
    setBusy(true);
    setErr(null);
    try {
      await api("vinculo-resposta", { method: "POST", json: { linkId: link.id, action, categories: cats } });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro.");
    } finally {
      setBusy(false);
    }
  }
  const labels = PRO_CATEGORIES as Record<string, string>;
  return (
    <Card className="space-y-2">
      <div>
        <p className="break-words text-[17px] font-bold text-[#F3F5F1]">{link.professionalName}</p>
        <p className="text-[13px] text-[#A7ADA7]">
          {link.roleLabel} · {link.status === "INVITED" ? "convite pendente" : "ativo"}
        </p>
        {link.message && <p className="mt-1 text-[13px] text-[#C9CEC8]">“{link.message}”</p>}
      </div>
      <div className="divide-y divide-[#2C322E]">
        {link.allowedCategories.map((c) => (
          <Toggle key={c} label={labels[c] ?? c} checked={cats.includes(c)} onChange={(on) => setCats((s) => (on ? [...s, c] : s.filter((x) => x !== c)))} />
        ))}
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {link.status === "INVITED" ? (
        <div className="grid grid-cols-2 gap-2">
          <PrimaryButton onClick={() => act("ACCEPT")} loading={busy}>Aceitar</PrimaryButton>
          <button type="button" onClick={() => act("DECLINE")} className="min-h-[52px] rounded-full border border-[#2C322E] text-[15px] font-semibold text-[#F3F5F1]">Recusar</button>
        </div>
      ) : (
        <>
          <PrimaryButton onClick={() => act("UPDATE")} loading={busy}>Salvar autorização</PrimaryButton>
          <button type="button" onClick={() => act("REVOKE")} className="min-h-[44px] w-full text-[15px] font-semibold text-red-300">Revogar acesso</button>
        </>
      )}
    </Card>
  );
}
