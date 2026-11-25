import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { House, ClipboardList, LogOut, Settings, User, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Toaster } from "@/components/ui/sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AbaSecao } from "@/components/AbaSecao";
import { AbaElenco } from "@/components/AbaElenco";
import { PlayerFormDialog } from "@/components/PlayerFormDialog";
import { DetalheJogo } from "@/components/jogo/DetalheJogo";
import { JogoFormDialog } from "@/components/jogo/JogoFormDialog";
import { AbaPagamentos } from "@/components/AbaPagamentos";
import { SectionHubSemSecao } from "@/components/SectionHubSemSecao";
import { OnboardingCarta } from "@/components/OnboardingCarta";
import {
  cancelCardClaim,
  claimCard,
  listMyCardClaims,
  listSectionCardClaims,
} from "@/lib/card-claim-queries";
import { AbaInicio } from "@/components/inicio/AbaInicio";
import { needsCardOnboarding } from "@/lib/card-claims";
import { getEventDrawEligible, listSectionPayments, setPlayerMonthly } from "@/lib/payment-queries";
import { getSectionFinance } from "@/lib/sections";
import {
  createPlayer,
  deletePlayer,
  listPlayers,
  updatePlayer,
  type PlayerInput,
} from "@/lib/player-queries";
import type { Player } from "@/lib/players";
import type { Payment } from "@/lib/payments";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";
import { getMySection } from "@/lib/sections";
import { useGameStyles } from "@/lib/game-style-queries";
import { clearPersistedQueryCache, persistQueriesForUser } from "@/lib/query-persistence";
import { clearUserDrafts } from "@/lib/draft-storage";
import { clearDraws } from "@/lib/draw-storage";
import {
  getConfirmedAttendance,
  type AttendanceStatus,
  type EventAttendance,
  type NewFootballEvent,
} from "@/lib/events";
import {
  cancelFootballEvent,
  createFootballEvent,
  deleteFootballEvent,
  listAttendanceForEvents,
  listEventAttendance,
  listSectionEvents,
  reactivateFootballEvent,
  updateEventAttendance,
  updateFootballEvent,
} from "@/lib/event-queries";
import { withDialog, withoutDialog } from "@/lib/navigation";
import { attendanceEventIds, resolveEventDialog } from "@/lib/event-dialog";

// ─── Search params ────────────────────────────────────────────────────────────

export type AppSearch = {
  aba: "inicio" | "elenco" | "pagamentos" | "secao";
  invite?: string;
  jogo?: string;
  visao?: "presenca" | "pagamento" | "times";
  dialogo?:
    | "novo-jogo"
    | "editar-jogo"
    | "novo-jogador"
    | "editar-jogador"
    | "novo-estilo"
    | "editar-estilo"
    | "criar-secao"
    | "entrar-secao";
  id?: string;
  // legados — só usados para compatibilidade
  etapa?: number;
  carta?: string;
};

function translateLegacy(raw: Record<string, unknown>): Partial<AppSearch> {
  const etapa = Number(raw["etapa"]);
  const carta = raw["carta"];
  const result: Partial<AppSearch> = {};

  if (etapa === 1 || etapa === 2) {
    result.aba = "elenco";
    if (carta === "novo") result.dialogo = "novo-jogador";
    else if (typeof carta === "string" && /^[0-9a-f-]{8,}$/i.test(carta)) {
      result.dialogo = "editar-jogador";
      result.id = carta;
    }
  } else if (etapa === 3) {
    result.aba = "inicio";
    result.visao = "presenca";
  } else if (etapa === 4) {
    result.aba = "inicio";
    result.visao = "times";
  }
  return result;
}

export function validateSearch(raw: Record<string, unknown>): AppSearch {
  // Compatibilidade com links antigos etapa= carta=
  const hasLegacy = "etapa" in raw;
  const legacy = hasLegacy ? translateLegacy(raw) : {};

  const rawAba = raw["aba"] ?? legacy.aba;
  const aba: AppSearch["aba"] =
    rawAba === "elenco" || rawAba === "pagamentos" || rawAba === "secao" ? rawAba : "inicio";

  const rawVisao = raw["visao"] ?? legacy.visao;
  const visao: AppSearch["visao"] =
    rawVisao === "presenca" || rawVisao === "pagamento" || rawVisao === "times"
      ? rawVisao
      : undefined;

  const rawDialogo = raw["dialogo"] ?? legacy.dialogo;
  const dialogoValues = [
    "novo-jogo",
    "editar-jogo",
    "novo-jogador",
    "editar-jogador",
    "novo-estilo",
    "editar-estilo",
    "criar-secao",
    "entrar-secao",
  ] as const;
  const dialogo = dialogoValues.includes(rawDialogo as (typeof dialogoValues)[number])
    ? (rawDialogo as AppSearch["dialogo"])
    : undefined;

  const rawJogo = raw["jogo"];
  const jogo =
    typeof rawJogo === "string" && /^[0-9a-f-]{8,}$/i.test(rawJogo) ? rawJogo : undefined;

  const rawId = raw["id"] ?? legacy.id;
  const id = typeof rawId === "string" && /^[0-9a-f-]{8,}$/i.test(rawId) ? rawId : undefined;
  const rawInvite = raw["invite"];
  const invite =
    typeof rawInvite === "string" && /^[a-z0-9]{4,32}$/i.test(rawInvite)
      ? rawInvite.toUpperCase()
      : undefined;

  return {
    aba,
    ...(invite ? { invite } : {}),
    ...(visao ? { visao } : {}),
    ...(dialogo ? { dialogo } : {}),
    ...(jogo ? { jogo } : {}),
    ...(id ? { id } : {}),
  };
}

// Mantém export legado para os testes existentes
export type HomeSearch = { etapa: 1 | 2 | 3 | 4; jogo?: string; carta?: string };
export function validateHomeSearch(search: Record<string, unknown>): HomeSearch {
  const etapa = Number(search["etapa"]);
  return {
    etapa: etapa === 2 || etapa === 3 || etapa === 4 ? (etapa as 2 | 3 | 4) : 1,
    ...(typeof search["jogo"] === "string" && /^[0-9a-f-]{8,}$/i.test(search["jogo"])
      ? { jogo: search["jogo"] }
      : {}),
    ...(search["carta"] === "novo" ||
    (typeof search["carta"] === "string" && /^[0-9a-f-]{8,}$/i.test(search["carta"]))
      ? { carta: search["carta"] as string }
      : {}),
  };
}

// ─── Rota ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute("/")({
  validateSearch,
  head: () => ({
    meta: [
      { title: "Elenco da Galera — Monte seu time" },
      {
        name: "description",
        content:
          "Monte o elenco da sua seção, crie cartas de jogadores e sorteie times equilibrados com a galera.",
      },
      { property: "og:title", content: "Elenco da Galera — Monte seu time" },
      {
        property: "og:description",
        content:
          "Monte o elenco da sua seção, crie cartas de jogadores e sorteie times equilibrados com a galera.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

// ─── Constantes ───────────────────────────────────────────────────────────────

const ABAS = [
  { id: "inicio" as const, label: "Início", icon: House },
  { id: "elenco" as const, label: "Elenco", icon: ClipboardList },
  { id: "pagamentos" as const, label: "Pagamentos", icon: Wallet },
  { id: "secao" as const, label: "Seção", icon: Settings },
] as const;

const EMPTY_PLAYERS: Player[] = [];
const EMPTY_ATTENDANCE: EventAttendance[] = [];
const EMPTY_PAYMENTS: Payment[] = [];

function isMissingDatabaseTable(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    (error.code === "PGRST205" || error.code === "42P01")
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

function Index() {
  const navigate = useNavigate({ from: "/" });
  const search = Route.useSearch();
  const aba = search.aba;

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signInLoading, setSignInLoading] = useState(false);
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null>(null);

  // ─── Auth ────────────────────────────────────────────────────────────────────

  useEffect(() => {
    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
      if (_event === "SIGNED_OUT" || _event === "USER_UPDATED") {
        queryClient.clear();
        clearPersistedQueryCache(session?.user.id);
        if (session?.user.id) {
          clearUserDrafts(session.user.id);
          clearDraws();
        }
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Unable to restore Supabase session:", error);
        toast.error("Não foi possível verificar seu login. Atualize a página e tente novamente.");
      }
      setSession(data.session);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [queryClient, session?.user.id]);

  useEffect(() => {
    if (!session?.user.id) return;
    if (previousUserId.current && previousUserId.current !== session.user.id) {
      queryClient.clear();
      clearPersistedQueryCache(previousUserId.current);
      clearUserDrafts(previousUserId.current);
      clearDraws();
    }
    previousUserId.current = session.user.id;
    return persistQueriesForUser(queryClient, session.user.id);
  }, [queryClient, session?.user.id]);

  // ─── Queries ─────────────────────────────────────────────────────────────────

  const sectionQuery = useQuery({
    queryKey: ["section"],
    queryFn: getMySection,
    enabled: !!session,
    staleTime: 5 * 60_000,
  });
  const section = sectionQuery.data ?? null;

  const gameStylesQuery = useGameStyles(section?.section_id);

  const playersQuery = useQuery({
    queryKey: ["players", section?.section_id],
    queryFn: () => listPlayers(section!.section_id),
    enabled: !!session && !!section,
    staleTime: 5 * 60_000,
  });
  const players = playersQuery.data ?? EMPTY_PLAYERS;

  const myClaimsQuery = useQuery({
    queryKey: ["card-claims", section?.section_id, session?.user.id],
    queryFn: () => listMyCardClaims(section!.section_id, session!.user.id),
    enabled: !!session && !!section,
    staleTime: 30_000,
  });
  const myClaims = myClaimsQuery.data ?? [];
  const pendingClaim = myClaims.find((c) => c.status === "PENDING") ?? null;
  const cardOnboarding =
    session && section && playersQuery.isSuccess && myClaimsQuery.isSuccess
      ? needsCardOnboarding(players, session.user.id, myClaims)
      : "none";
  const adminClaimsQuery = useQuery({
    queryKey: ["card-claims", section?.section_id, "admin"],
    queryFn: () => listSectionCardClaims(section!.section_id),
    enabled: !!session && !!section?.is_admin,
    refetchInterval: 30_000,
  });
  const unclaimedPlayers = useMemo(() => players.filter((p) => p.user_id === null), [players]);

  const eventsQuery = useQuery({
    queryKey: ["section-events", section?.section_id],
    queryFn: () => listSectionEvents(section!.section_id, section!.is_admin),
    enabled: !!session && !!section,
    refetchInterval: 15_000,
  });
  const events = eventsQuery.data ?? [];

  const eventIdsKey = useMemo(() => attendanceEventIds(events, new Date()).join(","), [events]);
  const sectionAttendanceQuery = useQuery({
    queryKey: ["section-attendance", section?.section_id, eventIdsKey],
    queryFn: () => listAttendanceForEvents(eventIdsKey ? eventIdsKey.split(",") : []),
    enabled: !!session && !!section && eventsQuery.isSuccess,
    refetchInterval: 15_000,
  });
  const sectionAttendance = sectionAttendanceQuery.data ?? EMPTY_ATTENDANCE;

  const selectedEventId = search.jogo ?? null;

  const setSelectedEventId = useCallback(
    (id: string | null) => {
      void navigate({
        search: (prev) => {
          const { jogo: _j, visao: _visao, dialogo: _dialogo, id: _id, ...rest } = prev;
          return id ? { ...rest, jogo: id } : rest;
        },
      });
    },
    [navigate],
  );

  useEffect(() => {
    if (!eventsQuery.data || !search.jogo) return;
    if (eventsQuery.data.some((event) => event.id === search.jogo)) return;
    void navigate({
      replace: true,
      search: (prev) => {
        const { jogo: _jogo, ...rest } = prev;
        return rest;
      },
    });
  }, [eventsQuery.data, navigate, search.jogo]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;

  const eventDialog = resolveEventDialog(search.dialogo, search.id, events, eventsQuery.isSuccess);
  useEffect(() => {
    if (eventDialog.mode !== "missing") return;
    toast.error("Jogo não encontrado ou sem permissão.");
    void navigate({ replace: true, search: (prev) => withoutDialog(prev) });
  }, [eventDialog.mode, navigate]);

  const attendanceQuery = useQuery({
    queryKey: ["event-attendance", selectedEvent?.id],
    queryFn: () => listEventAttendance(selectedEvent!.id),
    enabled: !!session && !!selectedEvent,
    refetchInterval: 10_000,
  });
  const attendance = attendanceQuery.data ?? EMPTY_ATTENDANCE;

  const financeQuery = useQuery({
    queryKey: ["section-finance", section?.section_id],
    queryFn: () => getSectionFinance(section!.section_id),
    enabled: !!session && !!section,
    staleTime: 5 * 60_000,
  });

  const paymentsQuery = useQuery({
    queryKey: ["payments", section?.section_id],
    queryFn: () => listSectionPayments(section!.section_id),
    enabled: !!session && !!section,
    refetchInterval: 15_000,
  });
  const payments = paymentsQuery.data ?? EMPTY_PAYMENTS;

  const eligibleQuery = useQuery({
    queryKey: ["draw-eligible", selectedEvent?.id],
    queryFn: () => getEventDrawEligible(selectedEvent!.id),
    enabled: !!session && !!selectedEvent?.is_charged,
    refetchInterval: 15_000,
  });
  const eligibleIds = useMemo(() => new Set(eligibleQuery.data ?? []), [eligibleQuery.data]);

  const allConfirmedPlayers = useMemo(() => {
    const byId = new Map(players.map((p) => [p.id, p]));
    return getConfirmedAttendance(attendance)
      .map((row) => byId.get(row.player_id))
      .filter((p): p is Player => p !== undefined);
  }, [attendance, players]);

  // Em jogo cobrado, só quem o banco libera (pago, liberado ou mensalista em dia) vai ao sorteio.
  const confirmedPlayers = useMemo(
    () =>
      selectedEvent?.is_charged
        ? allConfirmedPlayers.filter((p) => eligibleIds.has(p.id))
        : allConfirmedPlayers,
    [allConfirmedPlayers, eligibleIds, selectedEvent?.is_charged],
  );
  const missingPayers = useMemo(
    () =>
      selectedEvent?.is_charged ? allConfirmedPlayers.filter((p) => !eligibleIds.has(p.id)) : [],
    [allConfirmedPlayers, eligibleIds, selectedEvent?.is_charged],
  );

  const refreshPayments = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["payments"] }),
      queryClient.invalidateQueries({ queryKey: ["draw-eligible"] }),
      queryClient.invalidateQueries({ queryKey: ["month-summary"] }),
    ]);
  }, [queryClient]);

  // ─── Mutations / handlers ────────────────────────────────────────────────────

  async function refreshSectionData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["section"] }),
      queryClient.invalidateQueries({ queryKey: ["section-members"] }),
      queryClient.invalidateQueries({ queryKey: ["players"] }),
      queryClient.invalidateQueries({ queryKey: ["event-attendance"] }),
      queryClient.invalidateQueries({ queryKey: ["card-claims"] }),
    ]);
  }

  async function handleClaimCard(playerId: string) {
    await claimCard(playerId);
    await queryClient.invalidateQueries({ queryKey: ["card-claims"] });
  }

  async function handleCancelClaim(claimId: string) {
    try {
      await cancelCardClaim(claimId);
      await queryClient.invalidateQueries({ queryKey: ["card-claims"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cancelar o pedido.");
    }
  }

  const removeMutation = useMutation({
    mutationFn: (playerId: string) => deletePlayer(playerId, section!.section_id),
    onSuccess: () => {
      void refreshSectionData();
      toast.success("Jogador excluído.");
    },
    onError: (error) => {
      console.error("Player deletion failed:", error);
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir o jogador.");
    },
  });

  const monthlyMutation = useMutation({
    mutationFn: (player: Player) => setPlayerMonthly(player.id, !player.is_monthly),
    onSuccess: async (_data, player) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["players"] }),
        queryClient.invalidateQueries({ queryKey: ["payments"] }),
        queryClient.invalidateQueries({ queryKey: ["event-payments"] }),
        queryClient.invalidateQueries({ queryKey: ["draw-eligible"] }),
      ]);
      toast.success(
        player.is_monthly
          ? `${player.name} não é mais mensalista.`
          : `${player.name} agora é mensalista.`,
      );
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar."),
  });

  async function handleSubmitPlayerById(id: string | null, input: PlayerInput): Promise<Player> {
    if (!section) throw new Error("Entre ou crie uma seção antes de cadastrar seu jogador.");
    const target = id ? (players.find((p) => p.id === id) ?? null) : null;
    const saved = target
      ? await updatePlayer(target.id, input, section.section_id)
      : await createPlayer(input, section.section_id, { linkToSelf: true });
    if (target?.photo_url && target.photo_url === saved.photo_url) {
      await queryClient.invalidateQueries({
        queryKey: ["player-photo-signed-url", target.photo_url],
      });
    }
    await refreshSectionData();
    return saved;
  }

  const handleCreateEvent = useCallback(
    async (event: NewFootballEvent) => {
      const eventId = await createFootballEvent(event);
      await queryClient.invalidateQueries({ queryKey: ["section-events", event.section_id] });
      setSelectedEventId(eventId);
    },
    [queryClient, setSelectedEventId],
  );

  const refreshEvents = useCallback(
    async () =>
      queryClient.invalidateQueries({ queryKey: ["section-events", section?.section_id] }),
    [queryClient, section?.section_id],
  );

  const handleUpdateEvent = useCallback(
    async (event: NewFootballEvent & { id: string }) => {
      await updateFootballEvent(event);
      await refreshEvents();
      await queryClient.invalidateQueries({ queryKey: ["event-attendance", event.id] });
    },
    [queryClient, refreshEvents],
  );

  const handleEventAction = useCallback(
    async (action: () => Promise<void>, eventId: string, clearSelection = false) => {
      await action();
      await refreshEvents();
      await queryClient.invalidateQueries({ queryKey: ["event-attendance", eventId] });
      if (clearSelection && selectedEventId === eventId) setSelectedEventId(null);
    },
    [queryClient, refreshEvents, selectedEventId, setSelectedEventId],
  );

  // ─── Auth actions ────────────────────────────────────────────────────────────

  async function handleGoogleSignIn() {
    if (signInLoading) return;
    setSignInLoading(true);
    const invite = search.invite;
    if (invite) window.sessionStorage.setItem("pending-invite", invite);
    const redirectUrl = new URL(window.location.href);
    if (invite) redirectUrl.searchParams.set("invite", invite);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl.toString() },
    });
    if (error) {
      console.error("Google sign-in failed:", error);
      toast.error("Não foi possível iniciar o login com Google.");
    }
    setSignInLoading(false);
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Supabase sign-out failed:", error);
      toast.error("Não foi possível sair da conta.");
    }
  }

  // ─── Navegação ───────────────────────────────────────────────────────────────

  function goToAba(novaAba: AppSearch["aba"]) {
    void navigate({
      search: (prev) => {
        const next = withoutDialog(prev);
        const { jogo: _jogo, visao: _visao, ...rest } = next;
        return { ...rest, aba: novaAba };
      },
    });
  }

  const closeDialog = useCallback(
    () => void navigate({ search: (prev) => withoutDialog(prev) }),
    [navigate],
  );

  // ─── Render ──────────────────────────────────────────────────────────────────

  const hasSection = !!section;
  const showOnboarding = cardOnboarding === "create";
  const isAdmin = section?.is_admin ?? false;
  return (
    <div className="min-h-dvh">
      <Toaster
        position="bottom-center"
        offset={{ bottom: "calc(var(--bottom-nav-height) + var(--safe-bottom))" }}
      />

      {/* ── Cabeçalho fixo ────────────────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-30 border-b border-border/60 bg-background/90 backdrop-blur"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          {/* Logo + nome da seção (toque vai para aba Seção) */}
          <Button
            type="button"
            variant="ghost"
            className="h-11 min-w-0 flex-1 justify-start px-2 md:h-10"
            onClick={() => {
              if (session && hasSection) goToAba("secao");
            }}
            aria-label={hasSection ? "Ir para a seção" : undefined}
          >
            <img
              src="/elenco-da-galera.jpg"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-lg object-cover"
            />
            {session && !authLoading ? (
              hasSection ? (
                <span className="min-w-0 truncate font-display text-base font-bold uppercase tracking-tight text-foreground">
                  {section!.name}
                </span>
              ) : (
                <span className="font-display text-xl font-extrabold leading-none tracking-tight text-foreground">
                  ELENCO
                  <span className="text-primary"> DA GALERA</span>
                </span>
              )
            ) : (
              <span className="font-display text-xl font-extrabold leading-none tracking-tight text-foreground">
                ELENCO
                <span className="text-primary"> DA GALERA</span>
              </span>
            )}
          </Button>

          {/* Menu da conta */}
          {session && !authLoading && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton
                  icon={<User className="h-4 w-4 text-muted-foreground" />}
                  aria-label="Menu da conta"
                  className="shrink-0 rounded-full border border-border bg-card hover:border-primary/50"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {session.user.email && (
                  <>
                    <DropdownMenuLabel className="max-w-full truncate text-xs font-normal text-muted-foreground">
                      {session.user.email}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onClick={() => void handleSignOut()}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      {/* ── Conteúdo principal ────────────────────────────────────────────────── */}
      <main
        className={cn(
          "mx-auto max-w-6xl min-w-0 px-[max(1rem,env(safe-area-inset-left))] py-6 pr-[max(1rem,env(safe-area-inset-right))]",
          // padding inferior: barra de abas fixas no mobile + safe area via variáveis
          session && hasSection && !showOnboarding
            ? "pb-[calc(var(--bottom-nav-height)+var(--safe-bottom)+1rem)] md:pb-8"
            : "pb-8",
        )}
      >
        {authLoading ? (
          <LoadingState />
        ) : !session ? (
          <LoginScreen onSignIn={handleGoogleSignIn} loading={signInLoading} />
        ) : sectionQuery.isLoading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Carregando seção...</p>
        ) : sectionQuery.isError ? (
          <ErrorState
            message="Não foi possível carregar sua seção."
            onRetry={() => void sectionQuery.refetch()}
          />
        ) : !section ? (
          /* Sem seção: onboarding com dois botões grandes */
          <SectionHubSemSecao
            onChanged={refreshSectionData}
            {...(search.invite ? { invite: search.invite } : {})}
            initialDialogo={
              search.dialogo === "criar-secao" || search.dialogo === "entrar-secao"
                ? search.dialogo
                : undefined
            }
            onCloseDialogo={() => closeDialog()}
            onInviteConsumed={() =>
              void navigate({
                search: (prev) => {
                  const { invite: _invite, ...rest } = prev;
                  return rest;
                },
              })
            }
          />
        ) : playersQuery.isLoading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Carregando jogadores...</p>
        ) : playersQuery.isError ? (
          <ErrorState
            message={
              isMissingDatabaseTable(playersQuery.error)
                ? "O banco de dados ainda não foi atualizado. Aplique a migration section_players para carregar os jogadores."
                : "Não foi possível carregar os jogadores da seção."
            }
            onRetry={() => void playersQuery.refetch()}
          />
        ) : showOnboarding ? (
          <OnboardingCarta
            unclaimedPlayers={unclaimedPlayers}
            onCreate={(input) => handleSubmitPlayerById(null, input)}
            onClaim={handleClaimCard}
            draftKey={`draft:v1:${session.user.id}:${section.section_id}:onboarding`}
          />
        ) : (
          /* ── Abas ────────────────────────────────────────────────────────── */
          <>
            {pendingClaim && aba !== "inicio" && (
              <div
                role="status"
                className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-foreground"
              >
                <span>
                  Aguardando o admin confirmar que a carta{" "}
                  <strong>
                    {players.find((p) => p.id === pendingClaim.player_id)?.name ?? "escolhida"}
                  </strong>{" "}
                  é sua.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCancelClaim(pendingClaim.id)}
                >
                  Cancelar pedido
                </Button>
              </div>
            )}
            {aba === "inicio" && !selectedEventId && (
              <AbaInicio
                players={players}
                currentUserId={session.user.id}
                isAdmin={isAdmin}
                events={events}
                eventsLoading={eventsQuery.isLoading}
                eventsError={eventsQuery.isError}
                attendance={sectionAttendance}
                payments={payments}
                finance={financeQuery.data}
                pendingClaimPlayer={
                  pendingClaim
                    ? (players.find((p) => p.id === pendingClaim.player_id) ?? null)
                    : null
                }
                pendingValidationCount={payments.filter((p) => p.status === "REQUESTED").length}
                pendingCardClaimsCount={adminClaimsQuery.data?.length ?? 0}
                onRespond={async (eventId, playerId, status) => {
                  await updateEventAttendance(eventId, playerId, status);
                  await Promise.all([
                    queryClient.invalidateQueries({ queryKey: ["section-attendance"] }),
                    queryClient.invalidateQueries({ queryKey: ["event-attendance", eventId] }),
                  ]);
                  await refreshPayments();
                }}
                onOpenEvent={setSelectedEventId}
                onNewEvent={() =>
                  void navigate({ search: (prev) => ({ ...prev, dialogo: "novo-jogo" }) })
                }
                onEditCard={() => {
                  const own = players.find((p) => p.user_id === session.user.id);
                  if (!own) return;
                  // Mantém a aba atual: salvar ou cancelar volta para o Início.
                  void navigate({
                    search: (prev) => withDialog(prev, "editar-jogador", own.id),
                  });
                }}
                onCancelClaim={() => pendingClaim && void handleCancelClaim(pendingClaim.id)}
                onPaymentsChanged={refreshPayments}
                onGoTo={goToAba}
              />
            )}

            {aba === "inicio" && selectedEventId && !selectedEvent && (
              <p className="py-12 text-center text-sm text-muted-foreground">Carregando jogo...</p>
            )}

            {aba === "inicio" && selectedEvent && (
              <DetalheJogo
                event={selectedEvent}
                players={players}
                currentUserId={session.user.id}
                isAdmin={isAdmin}
                gameStyles={gameStylesQuery.data ?? []}
                attendance={attendance}
                attendanceLoading={
                  attendanceQuery.isLoading || (selectedEvent.is_charged && eligibleQuery.isLoading)
                }
                attendanceError={
                  attendanceQuery.isError || (selectedEvent.is_charged && eligibleQuery.isError)
                }
                payments={payments}
                eligibleIds={eligibleIds}
                drawPlayers={confirmedPlayers}
                missingPayers={missingPayers}
                finance={financeQuery.data}
                showTimes={search.visao === "times"}
                onBack={() => setSelectedEventId(null)}
                onEdit={() =>
                  void navigate({
                    search: (prev) => ({ ...prev, dialogo: "editar-jogo", id: selectedEvent.id }),
                  })
                }
                onCancel={() =>
                  handleEventAction(() => cancelFootballEvent(selectedEvent.id), selectedEvent.id)
                }
                onReactivate={() =>
                  handleEventAction(
                    () => reactivateFootballEvent(selectedEvent.id),
                    selectedEvent.id,
                  )
                }
                onDelete={() =>
                  handleEventAction(
                    () => deleteFootballEvent(selectedEvent.id),
                    selectedEvent.id,
                    true,
                  )
                }
                onSetAttendance={async (playerId, status: AttendanceStatus) => {
                  await updateEventAttendance(selectedEvent.id, playerId, status);
                  await Promise.all([
                    queryClient.invalidateQueries({
                      queryKey: ["event-attendance", selectedEvent.id],
                    }),
                    queryClient.invalidateQueries({ queryKey: ["section-attendance"] }),
                  ]);
                  await refreshPayments();
                }}
                onPaymentsChanged={refreshPayments}
                onOpenTimes={() =>
                  void navigate({ search: (prev) => ({ ...prev, visao: "times" }) })
                }
                onCloseTimes={() =>
                  void navigate({
                    search: (prev) => {
                      const { visao: _visao, ...rest } = prev;
                      return rest;
                    },
                  })
                }
              />
            )}

            {isAdmin && (
              <JogoFormDialog
                open={eventDialog.mode === "new" || eventDialog.mode === "edit"}
                editingEvent={eventDialog.mode === "edit" ? eventDialog.event : null}
                sectionId={section.section_id}
                gameStyles={gameStylesQuery.data ?? []}
                finance={financeQuery.data}
                attendanceCount={attendance.length}
                draftKey={`draft:v1:${session.user.id}:${section.section_id}:event:new`}
                onClose={closeDialog}
                onCreate={handleCreateEvent}
                onUpdate={handleUpdateEvent}
              />
            )}

            {aba === "elenco" && (
              <AbaElenco
                players={players}
                currentUserId={session.user.id}
                isAdmin={isAdmin}
                onDelete={(p) => removeMutation.mutate(p.id)}
                {...(isAdmin ? { onToggleMonthly: (p: Player) => monthlyMutation.mutate(p) } : {})}
                onNavigate={(params) =>
                  void navigate({ search: (prev) => ({ ...prev, ...params }) })
                }
              />
            )}

            {/* Formulário do jogador: aberto pela URL em qualquer aba, fecha na mesma aba. */}
            <PlayerDialogHost
              players={players}
              currentUserId={session.user.id}
              isAdmin={isAdmin}
              dialogo={search.dialogo}
              id={search.id}
              draftKeyPrefix={`draft:v1:${session.user.id}:${section.section_id}`}
              onSubmitPlayer={handleSubmitPlayerById}
              onClose={closeDialog}
            />

            {aba === "pagamentos" && (
              <AbaPagamentos
                sectionId={section.section_id}
                isAdmin={isAdmin}
                currentUserId={session.user.id}
                players={players}
                events={events}
                payments={payments}
                paymentsLoading={paymentsQuery.isLoading}
                paymentsError={paymentsQuery.isError}
                finance={financeQuery.data}
                onChanged={refreshPayments}
              />
            )}

            {aba === "secao" && (
              <AbaSecao
                section={section}
                search={search}
                onChanged={refreshSectionData}
                onNavigate={(params) =>
                  void navigate({ search: (prev) => ({ ...prev, ...params }) })
                }
                onCloseDialog={closeDialog}
              />
            )}
          </>
        )}
      </main>

      {/* ── Barra de abas (mobile: fixed bottom; desktop: no header) ─────────── */}
      {session && !authLoading && hasSection && !showOnboarding && (
        <>
          {/* Mobile: barra inferior fixa */}
          <nav
            aria-label="Navegação principal"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/95 backdrop-blur md:hidden"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <div className="mx-auto flex max-w-lg px-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]">
              {ABAS.map((a) => {
                const Icon = a.icon;
                const active = aba === a.id;
                return (
                  <Button
                    key={a.id}
                    type="button"
                    variant="ghost"
                    size="default"
                    aria-current={active ? "page" : undefined}
                    onClick={() => goToAba(a.id)}
                    className={cn(
                      "h-[var(--bottom-nav-height)] flex-1 flex-col gap-0.5 rounded-none px-2 py-2 text-xs font-bold uppercase tracking-wide",
                      active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{a.label}</span>
                  </Button>
                );
              })}
            </div>
          </nav>

          {/* Desktop: abas acima do conteúdo (sticky abaixo do header) */}
          <nav
            aria-label="Navegação principal"
            className="sticky top-[calc(env(safe-area-inset-top)+var(--app-header-height))] z-20 hidden border-b border-border/60 bg-background/90 backdrop-blur md:block"
          >
            <div className="mx-auto flex max-w-6xl gap-1 px-4 py-2">
              {ABAS.map((a) => {
                const Icon = a.icon;
                const active = aba === a.id;
                return (
                  <Button
                    key={a.id}
                    type="button"
                    size="sm"
                    aria-current={active ? "page" : undefined}
                    onClick={() => goToAba(a.id)}
                    className={cn(
                      "gap-2 rounded-lg border px-4 text-sm font-bold uppercase tracking-wide",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-glow-gold"
                        : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {a.label}
                  </Button>
                );
              })}
            </div>
          </nav>
        </>
      )}

      <footer className="border-t border-border/60 py-4 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
        ELENCO DA GALERA
      </footer>
    </div>
  );
}

// ─── Sub-componentes auxiliares ───────────────────────────────────────────────

function LoadingState() {
  return (
    <div className="space-y-4 py-12" role="status" aria-live="polite" aria-label="Carregando">
      <div className="mx-auto h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="mx-auto h-24 max-w-md animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

function LoginScreen({ onSignIn, loading }: { onSignIn: () => void; loading: boolean }) {
  return (
    <section className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
      <img
        src="/elenco-da-galera.jpg"
        alt=""
        aria-hidden="true"
        className="mx-auto mb-4 h-20 w-20 rounded-2xl object-cover shadow-glow-gold"
      />
      <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight text-foreground">
        ELENCO
        <span className="block text-primary">DA GALERA</span>
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Cartas para a galera e times equilibrados sem discussão.
      </p>
      <Button type="button" onClick={onSignIn} disabled={loading} size="lg" className="mt-6 w-full">
        {loading ? "Abrindo login..." : "Continuar com Google"}
      </Button>
    </section>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-12 text-center">
      <p className="text-sm text-destructive">{message}</p>
      <Button type="button" variant="link" onClick={onRetry} className="mt-3">
        Tentar novamente
      </Button>
    </div>
  );
}

function PlayerDialogHost({
  players,
  currentUserId,
  isAdmin,
  dialogo,
  id,
  draftKeyPrefix,
  onSubmitPlayer,
  onClose,
}: {
  players: Player[];
  currentUserId: string;
  isAdmin: boolean;
  dialogo: AppSearch["dialogo"];
  id: string | undefined;
  draftKeyPrefix: string;
  onSubmitPlayer: (id: string | null, input: PlayerInput) => Promise<Player>;
  onClose: () => void;
}) {
  const isNewPlayer = dialogo === "novo-jogador";
  const editingId = dialogo === "editar-jogador" ? (id ?? null) : null;
  const editingPlayer = editingId ? (players.find((p) => p.id === editingId) ?? null) : null;
  const ownPlayer = players.find((p) => p.user_id === currentUserId) ?? null;

  useEffect(() => {
    if (dialogo === "editar-jogador" && editingId && !editingPlayer) {
      toast.error("Jogador não encontrado ou sem permissão.");
      onClose();
    }
  }, [dialogo, editingId, editingPlayer, onClose]);

  async function handleSubmit(input: PlayerInput): Promise<Player> {
    if (editingId && !editingPlayer) {
      throw new Error("Jogador não encontrado ou sem permissão.");
    }
    const targetId = editingId ?? (ownPlayer && !isNewPlayer ? ownPlayer.id : null);
    return onSubmitPlayer(targetId, input);
  }

  function handleDone(saved: Player) {
    onClose();
    // No Elenco, rola até a carta salva; nas outras abas o elemento não existe.
    setTimeout(() => {
      const el = document.getElementById(`player-card-${saved.id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }

  return (
    <PlayerFormDialog
      open={isNewPlayer || !!editingPlayer}
      onOpenChange={(open) => !open && onClose()}
      editing={isNewPlayer ? null : editingPlayer}
      isNew={isNewPlayer}
      isAdmin={isAdmin}
      onSubmit={handleSubmit}
      onDone={handleDone}
      draftKey={`${draftKeyPrefix}:player:${isNewPlayer ? "new" : (editingId ?? "self")}`}
    />
  );
}
