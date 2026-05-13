"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { es } from "@/lib/i18n/es";

type Mode = "idle" | "create" | "join";

export default function LandingPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreate() {
    if (!name.trim()) {
      toast.error(es.errors.nameRequired);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? es.errors.generic);
        return;
      }
      localStorage.setItem(
        `acquire:session:${data.code}`,
        JSON.stringify({
          token: data.sessionToken,
          playerId: data.playerId,
          name: name.trim(),
        }),
      );
      router.push(`/r/${data.code}`);
    } catch {
      toast.error(es.errors.networkError);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin() {
    if (!name.trim()) {
      toast.error(es.errors.nameRequired);
      return;
    }
    const trimmedCode = code.trim().toUpperCase();
    if (trimmedCode.length !== 4) {
      toast.error(es.errors.invalidCode);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${trimmedCode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? es.errors.generic);
        return;
      }
      localStorage.setItem(
        `acquire:session:${trimmedCode}`,
        JSON.stringify({
          token: data.sessionToken,
          playerId: data.playerId,
          name: name.trim(),
        }),
      );
      router.push(`/r/${trimmedCode}`);
    } catch {
      toast.error(es.errors.networkError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">
            {es.landing.title}
          </h1>
          <p className="text-muted-foreground text-base">
            {es.landing.subtitle}
          </p>
        </div>

        {mode === "idle" && (
          <div className="space-y-3">
            <Button
              className="w-full"
              size="lg"
              onClick={() => setMode("create")}
            >
              {es.landing.createRoom}
            </Button>
            <Button
              className="w-full"
              variant="outline"
              size="lg"
              onClick={() => setMode("join")}
            >
              {es.landing.joinRoom}
            </Button>
          </div>
        )}

        {mode === "create" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-base font-medium">
                {es.landing.nameLabel}
              </label>
              <Input
                placeholder={es.landing.namePlaceholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                autoFocus
              />
            </div>
            <Button
              className="w-full"
              size="lg"
              onClick={handleCreate}
              disabled={loading}
            >
              {loading ? es.common.loading : es.landing.create}
            </Button>
            <Button
              className="w-full"
              variant="ghost"
              size="sm"
              onClick={() => setMode("idle")}
            >
              {es.common.back}
            </Button>
          </div>
        )}

        {mode === "join" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-base font-medium">
                {es.landing.nameLabel}
              </label>
              <Input
                placeholder={es.landing.namePlaceholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-base font-medium">
                {es.landing.codeLabel}
              </label>
              <Input
                placeholder={es.landing.codePlaceholder}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
                maxLength={4}
                className="uppercase tracking-widest text-center text-lg"
              />
            </div>
            <Button
              className="w-full"
              size="lg"
              onClick={handleJoin}
              disabled={loading}
            >
              {loading ? es.common.loading : es.landing.join}
            </Button>
            <Button
              className="w-full"
              variant="ghost"
              size="sm"
              onClick={() => setMode("idle")}
            >
              {es.common.back}
            </Button>
          </div>
        )}
      </Card>
    </main>
  );
}
