"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Flag, Lock, MessageSquare, Send } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface ConvItem {
  id: string;
  contextType: string;
  isClosed: boolean;
  blockedById: string | null;
  unreadCount: number;
  otherUser: { id: string; name: string; role: string };
  lastMessage: { body: string; createdAt: string } | null;
}

interface MsgItem {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  sender: { id: string; name: string };
}

export function ChatInbox({ isStudent }: { isStudent: boolean }) {
  const [convs, setConvs] = useState<ConvItem[]>([]);
  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "STUDENT" | "PATIENT">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MsgItem[]>([]);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const loadConvs = useCallback(async () => {
    const res = await fetch(`/api/chat/conversations?filter=${filter}`, { cache: "no-store" });
    if (res.ok) setConvs((await res.json()).conversations ?? []);
  }, [filter]);

  const loadMessages = useCallback(async (convId: string) => {
    const res = await fetch(`/api/chat/conversations/${convId}/messages`, { cache: "no-store" });
    if (res.ok) {
      setMessages((await res.json()).messages ?? []);
      void loadConvs();
    }
  }, [loadConvs]);

  useEffect(() => {
    const id = window.setTimeout(() => void loadConvs(), 0);
    return () => window.clearTimeout(id);
  }, [loadConvs]);

  useEffect(() => {
    if (!selectedId) return;
    const id = window.setTimeout(() => void loadMessages(selectedId), 0);
    return () => window.clearTimeout(id);
  }, [selectedId, loadMessages]);

  async function sendMsg(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    const res = await fetch(`/api/chat/conversations/${selectedId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft.trim() }),
    });
    if (res.ok) {
      setDraft("");
      await loadMessages(selectedId);
    } else {
      const j = await res.json();
      setMsg(j.error ?? "Não foi possível enviar a mensagem.");
    }
  }

  async function blockConv() {
    if (!selectedId) return;
    await fetch(`/api/chat/conversations/${selectedId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "BLOCK" }),
    });
    setMsg("Conversa bloqueada.");
    await loadConvs();
  }

  async function reportConv() {
    if (!selectedId) return;
    await fetch("/api/chat/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: selectedId, reason: "Comunicação inadequada" }),
    });
    setMsg("Denúncia registrada para revisão.");
  }

  return (
    <div className="space-y-4">
      {!isStudent && (
        <div className="flex flex-wrap gap-2">
          {(["ALL", "UNREAD", "STUDENT", "PATIENT"] as const).map((f) => (
            <Button key={f} variant={filter === f ? "primary" : "secondary"} onClick={() => setFilter(f)}>
              {f === "ALL" ? "Todas" : f === "UNREAD" ? "Não lidas" : f === "STUDENT" ? "Alunos" : "Pacientes"}
            </Button>
          ))}
        </div>
      )}

      {msg && <p className="text-xs text-[#CDFA48]">{msg}</p>}

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card padding="sm" className="space-y-2">
          {convs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#A1A1AA]">
              <MessageSquare className="mx-auto mb-2 h-6 w-6" />
              Nenhuma conversa ainda. O chat é exclusivo entre alunos e profissionais vinculados.
            </div>
          ) : (
            convs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full rounded-[12px] p-3 text-left text-xs ${
                  selectedId === c.id ? "bg-[#CDFA48]/15 text-[#F5F5F5]" : "bg-[#242424] text-[#A1A1AA]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F5F5F5]">{c.otherUser.name}</span>
                  {c.unreadCount > 0 && <Badge tone="accent">{c.unreadCount}</Badge>}
                </div>
                <p className="mt-1 truncate">{c.lastMessage?.body ?? "Sem mensagens"}</p>
              </button>
            ))
          )}
        </Card>

        <Card padding="md" className="flex min-h-[340px] flex-col justify-between space-y-3">
          {!selectedId ? (
            <p className="my-auto text-center text-sm text-[#A1A1AA]">
              Selecione uma conversa ao lado para visualizar o histórico.
            </p>
          ) : (
            <>
              <div className="flex justify-end gap-2 border-b border-white/[0.08] pb-2">
                <Button variant="secondary" onClick={blockConv}>
                  <Lock className="h-3.5 w-3.5" />
                  Bloquear
                </Button>
                <Button variant="secondary" onClick={reportConv}>
                  <Flag className="h-3.5 w-3.5" />
                  Denunciar
                </Button>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto py-2">
                {messages.map((m) => (
                  <div key={m.id} className="rounded-[12px] bg-[#242424] px-3 py-2 text-xs">
                    <p className="font-semibold text-[#CDFA48]">{m.sender.name}</p>
                    <p className="mt-0.5 text-[#F5F5F5]">{m.body}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={sendMsg} className="flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Escreva sua mensagem..."
                  className="min-h-[44px] flex-1 rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
                />
                <Button type="submit">
                  <Send className="h-4 w-4" />
                  Enviar
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
