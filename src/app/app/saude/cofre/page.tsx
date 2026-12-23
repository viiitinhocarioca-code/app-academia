"use client";

import { useRef, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Lock, Pencil, Trash2, Upload } from "lucide-react";
import {
  api,
  ApiError,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SelectInput,
  TextInput,
  fmtDateBr,
  useResource,
} from "@/components/saude/ui";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/modules/saude/contracts";
import type { HealthDocumentDTO } from "@/modules/saude/management";

export default function CofrePage() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<DocumentCategory | "">("");
  const [order, setOrder] = useState<"recentes" | "antigos" | "nome">("recentes");
  const qs = new URLSearchParams({ ordem: order, ...(q ? { q } : {}), ...(category ? { categoria: category } : {}) });
  const list = useResource<{ items: HealthDocumentDTO[]; counts: Record<string, number> }>(`documentos?${qs}`);
  const [uploading, setUploading] = useState(false);

  return (
    <SaudeShell title="Cofre de saúde" subtitle="Seus documentos protegidos" active="inicio">
      <MascotCard title="Documentos protegidos" text="Só você acessa. Links valem por poucos minutos." />

      {uploading ? (
        <UploadForm
          onDone={() => {
            setUploading(false);
            void list.reload();
          }}
          onCancel={() => setUploading(false)}
        />
      ) : (
        <PrimaryButton onClick={() => setUploading(true)}>
          <Upload className="mr-2 h-5 w-5" aria-hidden="true" /> Enviar documento
        </PrimaryButton>
      )}

      <TextInput label="Pesquisar por nome" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: receita" />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <SelectInput
          label="Categoria"
          value={category}
          onChange={(v) => setCategory(v as DocumentCategory | "")}
          options={[
            { value: "", label: "Todas" },
            ...Object.entries(DOCUMENT_CATEGORIES).map(([value, label]) => ({
              value,
              label: `${label}${list.data?.counts[value] ? ` (${list.data.counts[value]})` : ""}`,
            })),
          ]}
        />
        <SelectInput
          label="Ordenar"
          value={order}
          onChange={(v) => setOrder(v as typeof order)}
          options={[
            { value: "recentes", label: "Mais recentes" },
            { value: "antigos", label: "Mais antigos" },
            { value: "nome", label: "Nome" },
          ]}
        />
      </div>

      {list.loading && !list.data ? (
        <LoadingState />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data && list.data.items.length === 0 ? (
        <Notice>Nenhum documento encontrado.</Notice>
      ) : (
        <ul className="space-y-2">
          {list.data?.items.map((d) => (
            <DocItem key={d.id} doc={d} onChanged={list.reload} />
          ))}
        </ul>
      )}
      <Card className="flex items-start gap-3">
        <Lock className="h-5 w-5 shrink-0 text-[#CDEF7F]" aria-hidden="true" />
        <p className="text-[13px] text-[#A7ADA7]">
          Arquivos guardados fora da área pública do servidor. Cada abertura gera um link temporário e fica registrada.
        </p>
      </Card>
      <DisclaimerFooter>Aceita PDF, JPEG, PNG e WebP até 10 MB.</DisclaimerFooter>
    </SaudeShell>
  );
}

function DocItem({ doc, onChanged }: { doc: HealthDocumentDTO; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(doc.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(download: boolean) {
    setError(null);
    try {
      const { url } = await api<{ url: string }>(`documento-url?id=${doc.id}${download ? "&download=1" : ""}`);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível abrir.");
    }
  }
  async function rename() {
    setBusy(true);
    try {
      await api(`documentos?id=${doc.id}`, { method: "PATCH", json: { title: title.trim() } });
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível renomear.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Excluir “${doc.title}”? O arquivo será apagado.`)) return;
    setBusy(true);
    try {
      await api(`documentos?id=${doc.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
      setBusy(false);
    }
  }
  const Icon = doc.mimeType === "application/pdf" ? FileText : ImageIcon;
  return (
    <li className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
      <div className="flex items-start gap-3">
        <Icon className="h-6 w-6 shrink-0 text-[#CDEF7F]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {editing ? (
            <TextInput label="Nome" value={title} onChange={(e) => setTitle(e.target.value)} />
          ) : (
            <p className="break-words text-[16px] font-bold text-[#F3F5F1]">{doc.title}</p>
          )}
          <p className="text-[13px] text-[#A7ADA7]">
            {DOCUMENT_CATEGORIES[doc.category as DocumentCategory] ?? doc.category} ·{" "}
            {doc.documentDate ? fmtDateBr(doc.documentDate, { day: "2-digit", month: "short", year: "numeric" }) : `enviado em ${new Date(doc.createdAt).toLocaleDateString("pt-BR")}`} ·{" "}
            {(doc.sizeBytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB
          </p>
        </div>
      </div>
      {error && <p className="mt-2 text-[13px] text-red-300">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-1">
        {editing ? (
          <>
            <button type="button" onClick={rename} disabled={busy} className="min-h-[44px] px-3 text-[14px] font-semibold text-[#CDEF7F]">
              Salvar
            </button>
            <button type="button" onClick={() => setEditing(false)} className="min-h-[44px] px-3 text-[14px] text-[#A7ADA7]">
              Cancelar
            </button>
          </>
        ) : (
          <>
            <IconBtn label="Visualizar" onClick={() => open(false)} icon={<Eye className="h-5 w-5" />} />
            <IconBtn label="Baixar" onClick={() => open(true)} icon={<Download className="h-5 w-5" />} />
            <IconBtn label="Renomear" onClick={() => setEditing(true)} icon={<Pencil className="h-5 w-5" />} />
            <IconBtn label="Excluir" onClick={remove} icon={<Trash2 className="h-5 w-5" />} />
            <a href={`/app/saude/ocr?doc=${doc.id}&tipo=${doc.category === "PRESCRIPTION" ? "PRESCRIPTION" : "EXAM"}`} className="inline-flex min-h-[44px] items-center rounded-full border border-[#2C322E] px-3 text-[13px] text-[#CDEF7F]">Ler com IA</a>
          </>
        )}
      </div>
    </li>
  );
}

function IconBtn({ label, onClick, icon }: { label: string; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#2C322E] px-3 text-[13px] text-[#F3F5F1]"
    >
      {icon}
      {label}
    </button>
  );
}

function UploadForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("PRESCRIPTION");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!file) return setError("Selecione um arquivo.");
    if (file.size > 10 * 1024 * 1024) return setError("O arquivo passa de 10 MB.");
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.append("arquivo", file);
    form.append("titulo", title.trim() || file.name.replace(/\.[^.]+$/, ""));
    form.append("categoria", category);
    if (date) form.append("data", date);
    try {
      const res = await fetch("/api/student/saude/documentos", { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new ApiError(body.error ?? "Não foi possível enviar.", res.status);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sem conexão.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-3">
      <h3 className="text-[17px] font-bold text-[#F3F5F1]">Enviar documento</h3>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="block w-full text-[14px] text-[#A7ADA7] file:mr-3 file:min-h-[44px] file:rounded-full file:border-0 file:bg-[#232823] file:px-4 file:text-[#F3F5F1]"
      />
      <TextInput label="Nome do documento" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={file?.name ?? "Ex.: Receita dezembro"} />
      <SelectInput
        label="Categoria"
        value={category}
        onChange={(v) => setCategory(v as DocumentCategory)}
        options={Object.entries(DOCUMENT_CATEGORIES).map(([value, label]) => ({ value, label }))}
      />
      <TextInput label="Data do documento (opcional)" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={send} loading={saving}>
        Enviar
      </PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">
        Cancelar
      </button>
    </Card>
  );
}
