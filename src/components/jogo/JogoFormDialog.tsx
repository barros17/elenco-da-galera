import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Switch } from "@/components/ui/switch";
import { formatCents, formatDateTimeLabel, parseBRLToCents } from "@/lib/payments";
import type { SectionFinance } from "@/lib/sections";
import type { GameStyle } from "@/lib/game-style-queries";
import {
  INVALID_GOOGLE_MAPS_LINK_MESSAGE,
  isAllowedGoogleMapsLink,
  isGenericGoogleMapsLink,
} from "@/lib/event-location";
import { type FootballEvent, type GameModality, type NewFootballEvent } from "@/lib/events";
import { clearDraft, loadDraft, saveDraft } from "@/lib/draft-storage";
import { shouldSaveNewEventDraft } from "@/lib/event-dialog";

function centsToInput(cents: number | null | undefined): string {
  return cents ? (cents / 100).toFixed(2).replace(".", ",") : "";
}

const MODALITIES: Array<{ value: GameModality; label: string }> = [
  { value: "futsal", label: "Futsal" },
  { value: "fut7", label: "Fut7" },
  { value: "campo11", label: "Futebol de campo" },
];

function localDateTimeValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente.";
}

type Props = {
  open: boolean;
  /** Jogo em edição; nulo para criar um novo. */
  editingEvent: FootballEvent | null;
  sectionId: string;
  gameStyles: GameStyle[];
  finance: SectionFinance | undefined;
  /** Quantidade de respostas de presença do jogo (avisa ao mudar o formato). */
  attendanceCount: number;
  draftKey?: string | undefined;
  onClose: () => void;
  onCreate: (input: NewFootballEvent) => Promise<void>;
  onUpdate: (input: NewFootballEvent & { id: string }) => Promise<void>;
};

/** Formulário de criar/editar jogo (estado, rascunho, local e cobrança). */
export function JogoFormDialog({
  open,
  editingEvent,
  sectionId,
  gameStyles,
  finance,
  attendanceCount,
  draftKey,
  onClose,
  onCreate,
  onUpdate,
}: Props) {
  // ─── Estado do formulário de jogo ─────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState(() =>
    localDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  );
  const [endsAt, setEndsAt] = useState(() =>
    localDateTimeValue(new Date(Date.now() + 26 * 60 * 60 * 1000)),
  );
  const [modality, setModality] = useState<GameModality>("futsal");
  const [gameStyleId, setGameStyleId] = useState<string | null>(null);
  const [locationName, setLocationName] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [locationLink, setLocationLink] = useState("");
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [editingOriginalFormat, setEditingOriginalFormat] = useState<string | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [isCharged, setIsCharged] = useState(false);
  const [gameFee, setGameFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [formDirty, setFormDirty] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);

  const editingEventId = editingEvent?.id ?? null;

  // ─── Rascunho do form de jogo ─────────────────────────────────────────────
  useEffect(() => {
    if (!draftKey || open) return;
    const draft = loadDraft<{
      title: string;
      startsAt: string;
      endsAt: string;
      modality: GameModality;
      gameStyleId: string | null;
      locationName: string;
      locationAddress: string;
      locationLink: string;
    }>(draftKey);
    if (!draft) return;
    setTitle(draft.title);
    setStartsAt(draft.startsAt);
    setEndsAt(draft.endsAt);
    setModality(draft.modality);
    setGameStyleId(draft.gameStyleId);
    setLocationName(draft.locationName);
    setLocationAddress(draft.locationAddress);
    setLocationLink(draft.locationLink);
  }, [draftKey, open]);

  useEffect(() => {
    if (!draftKey || !shouldSaveNewEventDraft(open, editingEventId)) return;
    saveDraft(draftKey, {
      title,
      startsAt,
      endsAt,
      modality,
      gameStyleId,
      locationName,
      locationAddress,
      locationLink,
    });
  }, [
    open,
    editingEventId,
    draftKey,
    title,
    startsAt,
    endsAt,
    modality,
    gameStyleId,
    locationName,
    locationAddress,
    locationLink,
  ]);

  // ─── Abrir pop-up de edição (preenche form com dados do evento) ───────────
  useEffect(() => {
    const event = editingEvent;
    if (!event) return;
    setTitle(event.title);
    setStartsAt(localDateTimeValue(new Date(event.starts_at)));
    setEndsAt(localDateTimeValue(new Date(event.ends_at)));
    setModality(event.modality);
    setGameStyleId(event.game_style_id);
    setLocationName(event.location_name ?? "");
    setLocationAddress(event.location_address ?? "");
    setLocationLink(event.location_link ?? "");
    setLocationLat(event.location_lat);
    setLocationLng(event.location_lng);
    setEditingOriginalFormat(`${event.modality}:${event.game_style_id ?? ""}`);
    setLocationOpen(!!(event.location_name || event.location_address || event.location_link));
    setIsCharged(event.is_charged);
    setGameFee(centsToInput(event.game_fee_cents));
  }, [editingEvent]);

  function resetForm() {
    if (draftKey) clearDraft(draftKey);
    setTitle("");
    setModality("futsal");
    setGameStyleId(null);
    setLocationName("");
    setLocationAddress("");
    setLocationLink("");
    setLocationLat(null);
    setLocationLng(null);
    setEditingOriginalFormat(null);
    setLocationOpen(false);
    setIsCharged(false);
    setGameFee(centsToInput(finance?.default_game_fee_cents));
    setFormDirty(false);
  }

  // Abrir "Novo jogo" depois de editar outro jogo começa com o formulário limpo.
  useEffect(() => {
    if (open && !editingEvent && editingOriginalFormat !== null) resetForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingEvent]);

  // ─── Form validation & submit ─────────────────────────────────────────────
  const formatChanged =
    editingEventId !== null &&
    editingOriginalFormat !== null &&
    editingOriginalFormat !== `${modality}:${gameStyleId ?? ""}` &&
    attendanceCount > 0;

  const isFormDirty = formDirty;

  async function saveEvent() {
    if (!title.trim()) {
      toast.error("Informe o nome do jogo.");
      return;
    }
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      toast.error("O horário de término precisa ser depois do início.");
      return;
    }
    if (modality === "custom" && !gameStyleId) {
      toast.error("Selecione um estilo personalizado.");
      return;
    }
    if (locationLink.trim() && !isAllowedGoogleMapsLink(locationLink)) {
      toast.error(INVALID_GOOGLE_MAPS_LINK_MESSAGE);
      return;
    }
    if ((locationLat === null) !== (locationLng === null)) {
      toast.error("Latitude e longitude precisam ser informadas juntas.");
      return;
    }
    const feeCents = isCharged ? parseBRLToCents(gameFee) : null;
    if (isCharged && (feeCents === null || feeCents <= 0)) {
      toast.error("Informe o valor do jogo cobrado, por exemplo 15,00.");
      return;
    }

    setBusy(true);
    try {
      const input: NewFootballEvent = {
        section_id: sectionId,
        title: title.trim(),
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        modality,
        game_style_id: modality === "custom" ? gameStyleId : null,
        location_name: locationName.trim() || null,
        location_address: locationAddress.trim() || null,
        location_link: locationLink.trim() || null,
        location_lat: locationLat,
        location_lng: locationLng,
        is_charged: isCharged,
        game_fee_cents: feeCents,
      };
      if (editingEventId) {
        await onUpdate({ ...input, id: editingEventId });
        toast.success("Jogo atualizado.");
      } else {
        await onCreate(input);
        toast.success("Jogo criado. A galera já pode confirmar presença.");
      }
      resetForm();
      onClose();
    } catch (error) {
      console.error("Event save failed:", error);
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  // ─── Cobrança do jogo ─────────────────────────────────────────────────────
  const chargeFields = (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="event-charged">Cobrar este jogo</Label>
          <p className="text-xs text-muted-foreground">
            Só quem pagar (ou for mensalista em dia) entra no sorteio.
          </p>
        </div>
        <Switch
          id="event-charged"
          checked={isCharged}
          onCheckedChange={(checked) => {
            setFormDirty(true);
            setIsCharged(checked);
            if (checked && !gameFee) setGameFee(centsToInput(finance?.default_game_fee_cents));
          }}
        />
      </div>
      {isCharged && (
        <div className="space-y-1.5">
          <Label htmlFor="event-fee">Valor avulso (R$)</Label>
          <Input
            id="event-fee"
            inputMode="decimal"
            placeholder="15,00"
            value={gameFee}
            onChange={(e) => {
              setFormDirty(true);
              setGameFee(e.target.value);
            }}
          />
          {finance?.default_game_fee_cents ? (
            <p className="text-xs text-muted-foreground">
              Padrão da seção: {formatCents(finance.default_game_fee_cents)}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );

  // ─── Localização ─────────────────────────────────────────────────────────
  function useMyLocation() {
    if (!window.isSecureContext && window.location.hostname !== "localhost") {
      toast.error("A localização exige um contexto seguro (HTTPS).");
      return;
    }
    if (!navigator.geolocation) {
      toast.error("A geolocalização não está disponível neste dispositivo.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLat(Number(pos.coords.latitude.toFixed(7)));
        setLocationLng(Number(pos.coords.longitude.toFixed(7)));
        toast.success("Localização preenchida. Confirme as coordenadas antes de salvar.");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) toast.error("Permissão de localização negada.");
        else if (err.code === err.TIMEOUT) toast.error("Tempo esgotado ao obter sua localização.");
        else toast.error("Não foi possível obter sua localização.");
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  function clearLocation() {
    setLocationLat(null);
    setLocationLng(null);
    toast.success("Coordenadas removidas.");
  }

  return (
    <EventFormDialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={editingEventId ? "Editar jogo" : "Novo jogo"}
      isEditing={!!editingEventId}
      dirty={isFormDirty}
      busy={busy}
      form={{
        title,
        startsAt,
        endsAt,
        modality,
        gameStyleId,
        locationName,
        locationAddress,
        locationLink,
        locationLat,
        locationLng,
      }}
      gameStyles={gameStyles}
      formatChanged={formatChanged}
      locationOpen={locationOpen}
      titleInputRef={titleInputRef}
      extra={chargeFields}
      onChangeTitle={(value) => {
        setFormDirty(true);
        setTitle(value);
      }}
      onChangeStartsAt={(value) => {
        setFormDirty(true);
        setStartsAt(value);
      }}
      onChangeEndsAt={(value) => {
        setFormDirty(true);
        setEndsAt(value);
      }}
      onChangeModality={(mod, styleId) => {
        setFormDirty(true);
        setModality(mod);
        setGameStyleId(styleId);
      }}
      onChangeLocationName={(value) => {
        setFormDirty(true);
        setLocationName(value);
      }}
      onChangeLocationAddress={(value) => {
        setFormDirty(true);
        setLocationAddress(value);
      }}
      onChangeLocationLink={(value) => {
        setFormDirty(true);
        setLocationLink(value);
      }}
      onToggleLocation={setLocationOpen}
      onUseMyLocation={useMyLocation}
      onClearLocation={clearLocation}
      onSave={() => void saveEvent()}
    />
  );
}

// ─── Formulário de jogo (pop-up) ──────────────────────────────────────────────

type EventFormState = {
  title: string;
  startsAt: string;
  endsAt: string;
  modality: GameModality;
  gameStyleId: string | null;
  locationName: string;
  locationAddress: string;
  locationLink: string;
  locationLat: number | null;
  locationLng: number | null;
};

function EventFormDialog({
  open,
  onOpenChange,
  title: dialogTitle,
  isEditing,
  dirty,
  busy,
  form,
  gameStyles,
  formatChanged,
  locationOpen,
  titleInputRef,
  onChangeTitle,
  onChangeStartsAt,
  onChangeEndsAt,
  onChangeModality,
  onChangeLocationName,
  onChangeLocationAddress,
  onChangeLocationLink,
  onToggleLocation,
  onUseMyLocation,
  onClearLocation,
  onSave,
  extra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  isEditing: boolean;
  dirty: boolean;
  busy: boolean;
  form: EventFormState;
  gameStyles: GameStyle[];
  formatChanged: boolean;
  locationOpen: boolean;
  titleInputRef: React.RefObject<HTMLInputElement | null>;
  onChangeTitle: (v: string) => void;
  onChangeStartsAt: (v: string) => void;
  onChangeEndsAt: (v: string) => void;
  onChangeModality: (mod: GameModality, styleId: string | null) => void;
  onChangeLocationName: (v: string) => void;
  onChangeLocationAddress: (v: string) => void;
  onChangeLocationLink: (v: string) => void;
  onToggleLocation: (open: boolean) => void;
  onUseMyLocation: () => void;
  onClearLocation: () => void;
  onSave: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={dialogTitle}
      description={
        isEditing ? "Edite as informações do jogo." : "Preencha os dados do novo jogo da seção."
      }
      dirty={dirty}
      footer={({ requestClose }) => (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={requestClose}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button type="button" className="flex-1" onClick={onSave} disabled={busy}>
            {busy ? "Salvando..." : isEditing ? "Salvar alterações" : "Criar jogo"}
          </Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {/* Seção Básico */}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="event-title">Nome do jogo</Label>
            <Input
              id="event-title"
              ref={titleInputRef}
              value={form.title}
              onChange={(e) => onChangeTitle(e.target.value)}
              maxLength={80}
              placeholder="Pelada de sábado"
              autoFocus
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="event-start">Início</Label>
              <Input
                id="event-start"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => onChangeStartsAt(e.target.value)}
                required
              />
              {form.startsAt && (
                <p className="text-xs text-muted-foreground">
                  {formatDateTimeLabel(form.startsAt)}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="event-end">Término</Label>
              <Input
                id="event-end"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => onChangeEndsAt(e.target.value)}
                required
              />
              {form.endsAt && (
                <p className="text-xs text-muted-foreground">{formatDateTimeLabel(form.endsAt)}</p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-modality">Modalidade</Label>
            <NativeSelect
              id="event-modality"
              value={form.modality === "custom" ? (form.gameStyleId ?? "custom") : form.modality}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "futsal" || v === "fut7" || v === "campo11") {
                  onChangeModality(v, null);
                } else {
                  onChangeModality("custom", v === "custom" ? null : v);
                }
              }}
            >
              {MODALITIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {gameStyles.length > 0 && (
                <optgroup label="Estilos da seção">
                  {gameStyles.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name} ({style.players_per_team}x{style.players_per_team})
                    </option>
                  ))}
                </optgroup>
              )}
            </NativeSelect>
          </div>
          {formatChanged && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
              Este jogo já tem presenças. Ao trocar o formato, será necessário gerar o sorteio
              novamente.
            </p>
          )}
        </div>

        {extra}

        {/* Seção Local (opcional) */}
        <Collapsible open={locationOpen} onOpenChange={onToggleLocation}>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="w-full justify-between rounded-xl bg-muted/30 font-semibold"
            >
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                Local (opcional)
              </span>
              {locationOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-3 space-y-3 rounded-xl border border-border/70 bg-muted/10 p-4">
              <div className="space-y-2">
                <Label htmlFor="event-location-name">Nome do local</Label>
                <Input
                  id="event-location-name"
                  value={form.locationName}
                  maxLength={80}
                  onChange={(e) => onChangeLocationName(e.target.value)}
                  placeholder="Quadra do bairro"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="event-location-address">Endereço</Label>
                <Input
                  id="event-location-address"
                  value={form.locationAddress}
                  maxLength={200}
                  onChange={(e) => onChangeLocationAddress(e.target.value)}
                  placeholder="Rua, número, cidade"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="event-location-link">Link do Google Maps</Label>
                <Input
                  id="event-location-link"
                  type="url"
                  value={form.locationLink}
                  maxLength={500}
                  onChange={(e) => onChangeLocationLink(e.target.value)}
                  placeholder="https://maps.google.com/..."
                />
                {isGenericGoogleMapsLink(form.locationLink) && (
                  <p className="text-xs text-amber-700">
                    Esse link não aponta para um local específico. Adicione o endereço ou use sua
                    localização.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={onUseMyLocation}>
                  <LocateFixed className="mr-2 h-4 w-4" /> Usar minha localização
                </Button>
                {(form.locationLat !== null || form.locationLng !== null) && (
                  <>
                    <span className="text-xs text-muted-foreground">
                      {form.locationLat ?? "—"}, {form.locationLng ?? "—"}
                    </span>
                    <Button type="button" variant="ghost" size="sm" onClick={onClearLocation}>
                      Limpar
                    </Button>
                  </>
                )}
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </ResponsiveDialog>
  );
}
