import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { CalendarDays, CheckCircle2, Clock3, MapPin, ShieldCheck, Sparkles, Star, Trees } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { createBookingRequest } from '@/lib/bookings.functions';
import { calculateBookingTotal, formatRupees } from '@/lib/booking-utils';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

type Turf = Tables<'turfs'>;
type Slot = {
  id: string;
  starts_at: string | null;
  ends_at: string | null;
  hourly_price: number | null;
};

interface TurfBookingDialogProps {
  turf: Turf | null;
  open: boolean;
  user: User | null;
  onOpenChange: (open: boolean) => void;
}

function indiaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

function timeWindow(date: string) {
  const start = Date.parse(`${date}T00:00:00+05:30`);
  return { start: new Date(start).toISOString(), end: new Date(start + 24 * 60 * 60 * 1000).toISOString() };
}

export function TurfBookingDialog({ turf, open, user, onOpenChange }: TurfBookingDialogProps) {
  const today = indiaToday();
  const [bookedId, setBookedId] = useState('');
  const [date, setDate] = useState(today);
  const [selectedSlot, setSelectedSlot] = useState('');
  const queryClient = useQueryClient();
  const requestBooking = useServerFn(createBookingRequest);
  const turfId = turf?.id ?? '';
  const dateRange = timeWindow(date);

  const slotsQuery = useQuery({
    queryKey: ['slots', turfId, date],
    enabled: open && Boolean(turfId),
    queryFn: async (): Promise<Slot[]> => {
      const { data, error } = await supabase
        .from('available_turf_slots')
        .select('id, starts_at, ends_at, hourly_price')
        .eq('turf_id', turfId)
        .gte('starts_at', dateRange.start)
        .lt('starts_at', dateRange.end)
        .order('starts_at');
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const bookingMutation = useMutation({
    mutationFn: requestBooking,
    onSuccess: async (result) => {
      if (!result.ok) return;
      setBookedId(result.booking_id);
      setSelectedSlot('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['slots'] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
      ]);
    },
  });

  const selected = slotsQuery.data?.find((slot) => slot.id === selectedSlot);
  const total = calculateBookingTotal(turf?.hourly_price ?? 0, 1);
  const image = turf?.photo_urls[0];

  return (
    <Dialog open={open && Boolean(turf)} onOpenChange={onOpenChange}>
      {turf && (
        <DialogContent className="max-h-[92dvh] w-[calc(100%-24px)] max-w-3xl overflow-y-auto p-0 sm:w-full">
          {bookedId ? (
            <div className="px-6 py-10 sm:px-10">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 aria-hidden="true" className="size-7" />
              </div>
              <DialogHeader className="mt-5 text-center sm:text-center">
                <DialogTitle className="font-display text-2xl">Your booking request is saved</DialogTitle>
                <DialogDescription className="mt-2 leading-6">
                  The selected time is held for this booking. Online payment is not set up yet, so nothing has been charged.
                </DialogDescription>
              </DialogHeader>
              <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-secondary p-4 text-center">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Booking ID</div>
                <div className="mt-1 break-all font-mono text-sm font-bold text-foreground">{bookedId}</div>
                <div className="mt-3 text-sm font-semibold text-primary">Payment status · Pending</div>
              </div>
              <div className="mt-6 flex justify-center gap-3">
                <Button asChild variant="outline"><Link to="/bookings">My bookings</Link></Button>
                <Button onClick={() => onOpenChange(false)}>Done</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative h-48 overflow-hidden rounded-t-lg bg-secondary sm:h-64">
                {image ? (
                  <img src={image} alt={`${turf.name} playing surface`} width={1248} height={832} className="size-full object-cover" loading="lazy" />
                ) : <div className="grid size-full place-items-center text-primary"><Trees aria-hidden="true" className="size-10" /></div>}
                <div className="absolute bottom-3 left-3 rounded-full border border-border bg-card/95 px-3 py-1 text-xs font-semibold">Sample venue · Nashik</div>
              </div>
              <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_0.92fr]">
                <section>
                  <DialogHeader>
                    <DialogTitle className="font-display text-2xl font-bold sm:text-3xl">{turf.name}</DialogTitle>
                    <DialogDescription className="flex items-center gap-1.5 pt-1">
                      <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />
                      {turf.neighborhood}, {turf.city} · Approximate demo location
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground">
                      <Star aria-hidden="true" className="size-4 fill-current" /> {turf.rating.toFixed(1)}
                      <span className="font-normal">({turf.review_count} sample reviews)</span>
                    </span>
                    {turf.supported_sports.map((sport) => (
                      <span key={sport} className="rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground">{sport}</span>
                    ))}
                  </div>
                  <p className="mt-5 text-sm leading-6 text-muted-foreground">{turf.description}</p>
                  <h3 className="mt-6 font-display font-semibold">Facilities</h3>
                  <ul className="mt-3 grid grid-cols-2 gap-3 text-sm text-muted-foreground">
                    {turf.facilities.map((facility) => (
                      <li key={facility} className="flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-4 text-primary" />{facility}</li>
                    ))}
                  </ul>
                  <p className="mt-6 rounded-xl border border-border bg-muted p-3 text-xs leading-5 text-muted-foreground">
                    Demo information only: venue names, ratings, hours, prices and locations are sample data and aren’t verified business details.
                  </p>
                </section>

                <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-xl font-bold">Reserve a time</div>
                      <p className="mt-1 text-sm text-muted-foreground">Choose a date and an open one-hour slot.</p>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-xl font-bold text-primary">{formatRupees(turf.hourly_price)}</div>
                      <div className="text-xs text-muted-foreground">per hour · sample price</div>
                    </div>
                  </div>
                  <label htmlFor="booking-date" className="mb-2 mt-5 flex items-center gap-2 text-sm font-semibold">
                    <CalendarDays aria-hidden="true" className="size-4 text-primary" /> Booking date
                  </label>
                  <input
                    id="booking-date"
                    type="date"
                    min={today}
                    value={date}
                    onChange={(event) => { setDate(event.target.value); setSelectedSlot(''); }}
                    className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  />

                  <div className="mb-3 mt-5 flex items-center gap-2 text-sm font-semibold">
                    <Clock3 aria-hidden="true" className="size-4 text-primary" /> Available times
                  </div>
                  {slotsQuery.isPending ? (
                    <div role="status" className="grid min-h-28 place-items-center rounded-xl bg-muted text-sm text-muted-foreground">Checking availability…</div>
                  ) : slotsQuery.isError ? (
                    <div role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">Couldn’t load the available times. Please try again.</div>
                  ) : slotsQuery.data?.length ? (
                    <div className="grid grid-cols-3 gap-2">
                      {slotsQuery.data.map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlot(slot.id)}
                          aria-pressed={selectedSlot === slot.id}
                          className={`min-h-10 rounded-lg border px-2 py-2 text-xs font-semibold sm:text-sm ${selectedSlot === slot.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-accent'}`}
                        >
                          {slot.starts_at ? new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(slot.starts_at)) : 'Time unavailable'}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground">No open times for this demo venue on that date.</div>
                  )}

                  <div className="mt-5 rounded-xl bg-secondary p-4">
                    <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">1 hour</span><span className="font-semibold">{formatRupees(selected?.hourly_price ?? total)}</span></div>
                    <div className="my-3 border-t border-border" />
                    <div className="flex justify-between gap-3 font-semibold"><span>Estimated total</span><span>{formatRupees(selected?.hourly_price ?? total)}</span></div>
                  </div>
                  {bookingMutation.error && <p role="alert" className="mt-3 text-sm text-destructive">That slot is no longer available. Please choose another time.</p>}
                  {user ? (
                    <Button className="mt-4 h-11 w-full" disabled={!selectedSlot || bookingMutation.isPending || !user} onClick={() => bookingMutation.mutate({ data: { slotId: selectedSlot } })}>
                      {bookingMutation.isPending ? 'Saving your request…' : `Reserve for ${formatRupees(selected?.hourly_price ?? total)}`}
                    </Button>
                  ) : (
                    <Button asChild className="mt-4 h-11 w-full"><Link to="/auth">Sign in to reserve this time</Link></Button>
                  )}
                  <div className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                    <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                    This demo saves the booking with payment pending. No money is collected until you connect a payment service.
                  </div>
                </section>
              </div>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}