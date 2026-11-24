import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp } from "lucide-react";
import { ptBR } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { scheduleFrom, splitSchedule } from "@/lib/event-datetime";
import { formatDateTimeLabel } from "@/lib/payments";

// O iOS dá ao campo de horário uma largura mínima própria; sem isso ele invade a coluna ao lado.
const TIME_INPUT =
  "block w-full min-w-0 max-w-full appearance-none text-left [&::-webkit-date-and-time-value]:text-left";

type Props = {
  startsAt: string;
  endsAt: string;
  onChange: (startsAt: string, endsAt: string) => void;
};

function toDate(date: string): Date | undefined {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * Data e horário do jogo com calendário próprio (sempre gregoriano).
 * O campo nativo de data do iPhone segue o calendário do aparelho (ex.: budista).
 */
export function DataHoraJogo({ startsAt, endsAt, onChange }: Props) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { date, startTime, endTime } = splitSchedule(startsAt, endsAt);
  const { endsNextDay } = scheduleFrom(date, startTime, endTime);
  const selectedDay = toDate(date);
  const dateLabel = formatDateTimeLabel(`${date}T00:00`).split(" às ")[0];

  function update(next: { date?: string; startTime?: string; endTime?: string }) {
    const s = scheduleFrom(next.date ?? date, next.startTime ?? startTime, next.endTime ?? endTime);
    onChange(s.startsAt, s.endsAt);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="event-date">Data</Label>
        <Button
          id="event-date"
          type="button"
          variant="outline"
          className="w-full justify-between font-normal"
          aria-expanded={calendarOpen}
          onClick={() => setCalendarOpen((open) => !open)}
        >
          <span className="flex items-center gap-2 first-letter:uppercase">
            <CalendarDays className="h-4 w-4 text-primary" />
            {dateLabel || "Escolha a data"}
          </span>
          {calendarOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        {calendarOpen && (
          <div className="flex justify-center rounded-xl border border-border">
            <Calendar
              mode="single"
              locale={ptBR}
              {...(selectedDay ? { selected: selectedDay, defaultMonth: selectedDay } : {})}
              onSelect={(day) => {
                if (!day) return;
                update({ date: toIsoDate(day) });
                setCalendarOpen(false);
              }}
              className="[--cell-size:2.5rem]"
              classNames={{ today: "rounded-md text-primary font-bold" }}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="event-start-time">Início</Label>
          <Input
            id="event-start-time"
            type="time"
            className={TIME_INPUT}
            value={startTime}
            onChange={(e) => e.target.value && update({ startTime: e.target.value })}
            required
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="event-end-time">Término</Label>
          <Input
            id="event-end-time"
            type="time"
            className={TIME_INPUT}
            value={endTime}
            onChange={(e) => e.target.value && update({ endTime: e.target.value })}
            required
          />
        </div>
      </div>
      {endsNextDay && <p className="text-xs text-muted-foreground">Termina no dia seguinte.</p>}
    </div>
  );
}
