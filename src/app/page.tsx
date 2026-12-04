"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ModelViewer from "@/components/ModelViewer";
import {
  AI_MODELS,
  TASK_STORAGE_KEY,
  TEXTURE_MODELS,
  isSmartTopology,
  type TaskRecord,
} from "@/lib/types";

const EXAMPLE_PROMPTS = [
  "un casque de chevalier médiéval en acier orné, style jeu vidéo",
  "un vaisseau spatial rétro-futuriste, faible polygone, textures vives",
  "un champignon magique lumineux, style cartoon, éclat de cristal",
  "un renard mignon assis, style peluche, textures douces",
];

const STATUS_LABELS: Record<TaskRecord["status"], string> = {
  PENDING: "En file d'attente",
  IN_PROGRESS: "Génération en cours",
  SUCCEEDED: "Terminé",
  FAILED: "Échec",
};

function storedTasks(): { id: string; prompt: string; createdAt: number }[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TASK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { id: string; prompt: string; createdAt: number }[];
    return Array.isArray(parsed) ? parsed.filter((t) => t && typeof t.id === "string") : [];
  } catch {
    return [];
  }
}

function persistTasks(tasks: TaskRecord[]) {
  try {
    window.localStorage.setItem(
      TASK_STORAGE_KEY,
      JSON.stringify(
        tasks.map((t) => ({ id: t.id, prompt: t.prompt, createdAt: t.createdAt })),
      ),
    );
  } catch {
    // quota exceeded or private mode: history is simply not persisted
  }
}

export default function HomePage() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [prompt, setPrompt] = useState("");
  const [aiModel, setAiModel] = useState<string>("latest");
  const [textureModel, setTextureModel] = useState<string>("meshy-7");
  const [enablePbr, setEnablePbr] = useState(true);
  const [topology, setTopology] = useState<"triangle" | "quad">("triangle");
  const [polycount, setPolycount] = useState("");
  const [texturePrompt, setTexturePrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [demoMode, setDemoMode] = useState<boolean | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tasksRef = useRef<TaskRecord[]>([]);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  const refreshTask = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/tasks/${id}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<TaskRecord>;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: data.status ?? t.status,
                progress: data.progress ?? t.progress,
                error: data.error ?? null,
                thumbnailUrl: data.thumbnailUrl ?? t.thumbnailUrl,
                modelUrls: data.modelUrls ?? t.modelUrls,
              }
            : t,
        ),
      );
    } catch {
      // network hiccup: the next poll will retry
    }
  }, []);

  useEffect(() => {
    const stored = storedTasks();
    if (stored.length > 0) {
      queueMicrotask(() => {
        setTasks(
          stored.map((t) => ({
            ...t,
            status: "PENDING" as const,
            progress: 0,
            error: null,
            thumbnailUrl: null,
            modelUrls: null,
          })),
        );
      });
    }

    fetch("/api/health", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { apiKeyConfigured?: boolean; demoMode?: boolean }) => {
        setKeyConfigured(Boolean(data.apiKeyConfigured));
        setDemoMode(Boolean(data.demoMode));
      })
      .catch(() => setKeyConfigured(false));
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const active = tasksRef.current.filter(
        (t) => t.status === "PENDING" || t.status === "IN_PROGRESS",
      );
      for (const task of active) {
        void refreshTask(task.id);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [refreshTask]);

  useEffect(() => {
    if (tasks.length === 0) return;
    const finished = tasks.every((t) => t.status === "SUCCEEDED" || t.status === "FAILED");
    if (!finished) return;
    persistTasks(tasks.filter((t) => t.status === "SUCCEEDED"));
  }, [tasks]);

  const generate = useCallback(async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          aiModel,
          textureModel,
          enablePbr,
          topology,
          targetPolycount: polycount ? Number(polycount) : undefined,
          texturePrompt: texturePrompt || undefined,
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error ?? "Impossible de lancer la génération.");
        return;
      }
      setTasks((prev) => [
        {
          id: data.id!,
          prompt,
          createdAt: Date.now(),
          status: "PENDING",
          progress: 0,
          error: null,
          thumbnailUrl: null,
          modelUrls: null,
        },
        ...prev,
      ]);
    } catch {
      setError("Erreur réseau : impossible de contacter le serveur.");
    } finally {
      setGenerating(false);
    }
  }, [prompt, aiModel, textureModel, enablePbr, topology, polycount, texturePrompt, generating]);

  const removeTask = useCallback((id: string) => {
    setTasks((prev) => {
      const next = prev.filter((t) => t.id !== id);
      persistTasks(next.filter((t) => t.status === "SUCCEEDED"));
      return next;
    });
    setSelectedId((current) => (current === id ? null : current));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const selected = tasks.find((t) => t.id === selectedId) ?? null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 text-xl font-black text-white shadow-lg shadow-violet-500/30">
            3D
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Forge 3D</h1>
            <p className="text-sm text-slate-400">Génération IA texte → 3D, propulsée par Meshy</p>
          </div>
        </div>
        {demoMode === true && (
          <span className="rounded-full border border-sky-400/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300">
            🎮 Mode démo — générations simulées, aucune clé Meshy requise
          </span>
        )}
        {demoMode === false && keyConfigured === false && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
            Clé API Meshy manquante : ajoutez <code className="font-mono">MESHY_API_KEY</code> dans{" "}
            <code className="font-mono">.env.local</code> puis redémarrez le serveur.
          </p>
        )}
      </header>

      <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
        <aside className="h-fit rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl shadow-black/20 backdrop-blur lg:sticky lg:top-8">
          <h2 className="text-lg font-semibold">Créer un modèle</h2>
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void generate();
            }}
          >
            <div>
              <label htmlFor="prompt" className="text-sm font-medium text-slate-300">
                Décrivez votre modèle
              </label>
              <textarea
                id="prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                maxLength={800}
                placeholder="Ex. : un golem de pierre gardien de forêt, style jeu vidéo, textures mousse et lichen"
                className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-violet-400/60 focus:ring-2 focus:ring-violet-500/20"
              />
              <div className="mt-1 text-right text-xs text-slate-500">{prompt.length}/800</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setPrompt(example)}
                    className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300 transition hover:border-violet-400/50 hover:text-white"
                  >
                    {example.slice(0, 34)}…
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ai-model" className="text-sm font-medium text-slate-300">
                  Modèle IA
                </label>
                <select
                  id="ai-model"
                  value={aiModel}
                  onChange={(event) => setAiModel(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
                >
                  {AI_MODELS.map((model) => (
                    <option key={model.value} value={model.value} className="bg-slate-900">
                      {model.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="texture-model" className="text-sm font-medium text-slate-300">
                  Texturation
                </label>
                <select
                  id="texture-model"
                  value={textureModel}
                  onChange={(event) => setTextureModel(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-violet-400/60"
                >
                  {TEXTURE_MODELS.map((model) => (
                    <option key={model.value} value={model.value} className="bg-slate-900">
                      {model.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="texture-prompt" className="text-sm font-medium text-slate-300">
                Guide de texture <span className="text-slate-500">(facultatif)</span>
              </label>
              <input
                id="texture-prompt"
                value={texturePrompt}
                onChange={(event) => setTexturePrompt(event.target.value)}
                maxLength={800}
                placeholder="Ex. : métal usé avec gravures dorées"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none placeholder:text-slate-500 focus:border-violet-400/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="topology" className="text-sm font-medium text-slate-300">
                  Topologie
                </label>
                <select
                  id="topology"
                  value={topology}
                  onChange={(event) => setTopology(event.target.value === "quad" ? "quad" : "triangle")}
                  disabled={isSmartTopology(aiModel)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-violet-400/60 disabled:opacity-40"
                >
                  <option value="triangle" className="bg-slate-900">Triangles</option>
                  <option value="quad" className="bg-slate-900">Quads</option>
                </select>
              </div>
              <div>
                <label htmlFor="polycount" className="text-sm font-medium text-slate-300">
                  Polygones cibles
                </label>
                <input
                  id="polycount"
                  value={polycount}
                  onChange={(event) => setPolycount(event.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                  placeholder="30000 (défaut)"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none placeholder:text-slate-500 focus:border-violet-400/60"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={enablePbr}
                onChange={(event) => setEnablePbr(event.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
              Cartes PBR (métal / rugosité / normal)
            </label>

            {error && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="mt-1 w-full rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? "Envoi…" : "Générer le modèle 3D"}
            </button>
            <p className="text-center text-xs text-slate-500">
              Chaque génération consomme des crédits sur votre compte Meshy.
            </p>
          </form>
        </aside>

        <main>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Mes créations</h2>
            <span className="text-sm text-slate-500">{tasks.length} modèle(s)</span>
          </div>

          {tasks.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-20 text-center">
              <div className="text-5xl">🧊</div>
              <p className="mt-4 max-w-md text-slate-400">
                Aucun modèle pour l&apos;instant. Décrivez un objet à gauche et l&apos;IA le générera
                en 3D — texturé, exportable en GLB, OBJ, FBX, STL et USDZ.
              </p>
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] shadow-lg shadow-black/20 transition hover:border-violet-400/40"
                >
                  <button
                    type="button"
                    onClick={() => task.status === "SUCCEEDED" && setSelectedId(task.id)}
                    disabled={task.status !== "SUCCEEDED"}
                    className="block aspect-square w-full cursor-pointer overflow-hidden bg-black/30 disabled:cursor-default"
                  >
                    {task.status === "SUCCEEDED" && task.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={task.thumbnailUrl}
                        alt={task.prompt}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : task.status === "FAILED" ? (
                      <span className="flex h-full w-full items-center justify-center text-4xl">⚠️</span>
                    ) : (
                      <span className="shimmer flex h-full w-full flex-col items-center justify-center gap-2 text-sm text-slate-400">
                        <span className="text-2xl">⏳</span>
                        {STATUS_LABELS[task.status]}
                        {task.status === "IN_PROGRESS" && ` · ${task.progress}%`}
                      </span>
                    )}
                  </button>
                  <div className="flex flex-col gap-2 p-3">
                    <p className="line-clamp-2 min-h-10 text-sm text-slate-300" title={task.prompt}>
                      {task.prompt}
                    </p>
                    {task.status === "FAILED" && task.error && (
                      <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-xs text-red-300">
                        {task.error}
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          task.status === "SUCCEEDED"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : task.status === "FAILED"
                              ? "bg-red-500/15 text-red-300"
                              : "bg-violet-500/15 text-violet-300"
                        }`}
                      >
                        {STATUS_LABELS[task.status]}
                        {task.status === "IN_PROGRESS" && ` ${task.progress}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeTask(task.id)}
                        className="rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-white/5 hover:text-red-300"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="grid max-h-[90vh] w-full max-w-6xl grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d17] shadow-2xl lg:grid-cols-[1fr_320px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative h-[50vh] bg-gradient-to-b from-white/[0.04] to-transparent lg:h-[70vh]">
              <ModelViewer
                src={`/api/download?id=${selected.id}&format=glb&inline=1`}
                alt={selected.prompt}
              />
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">Aperçu 3D</h3>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-lg px-2 py-1 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <p className="text-sm text-slate-300">{selected.prompt}</p>
              <p className="text-xs text-slate-500">
                Créé le {new Date(selected.createdAt).toLocaleString("fr-FR")}
              </p>
              <div>
                <p className="mb-2 text-sm font-medium text-slate-300">Télécharger</p>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(selected.modelUrls ?? {}).map((format) => (
                    <a
                      key={format}
                      href={`/api/download?id=${selected.id}&format=${format}`}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-200 transition hover:border-violet-400/50 hover:text-white"
                    >
                      {format}
                    </a>
                  ))}
                </div>
              </div>
              <p className="mt-auto text-xs text-slate-500">
                Faites glisser pour tourner, molette pour zoomer. Les fichiers Meshy expirent au
                bout de 3 jours : téléchargez-les à temps.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
