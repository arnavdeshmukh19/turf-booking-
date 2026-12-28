import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowRight, BadgeCheck, CalendarDays, CircleHelp, MapPin, Search, ShieldCheck, Sparkles, Star, Trees, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TurfBookingDialog } from '@/components/turf-booking-dialog';
import { TurfMap } from '@/components/turf-map';
import { formatRupees } from '@/lib/booking-utils';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { z } from 'zod';

type Turf = Tables<'turfs'>;

const searchSchema = z.object({
  city: z.string().default('Nashik').catch('Nashik'),
  area: z.string().default('').catch(''),
  sport: z.string().default('All').catch('All'),
});

export const Route = createFileRoute('/')({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: 'TurfBook — Find your game in Nashik' },
      { name: 'description', content: 'Discover sample football and cricket turfs around Nashik and explore hourly availability with TurfBook.' },
      { property: 'og:title', content: 'TurfBook — Find your game in Nashik' },
      { property: 'og:description', content: 'Explore local football and cricket turfs and available hours with TurfBook.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

function TurfCard({ turf, onSelect, highlighted }: { turf: Turf; onSelect: () => void; highlighted: boolean }) {
  const image = turf.photo_urls[0];

  return (
    <Card className={`overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-md ${highlighted ? 'border-primary ring-2 ring-primary/15' : 'border-border'}`}>
      <button type="button" onClick={onSelect} className="w-full text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
        <div className="relative aspect-[1.9/1] overflow-hidden bg-muted">
          {image ? <img src={image} alt={`${turf.name} sample venue`} width={1248} height={832} loading="lazy" className="size-full object-cover transition-transform duration-300 hover:scale-[1.025]" /> : <div className="grid size-full place-items-center text-primary"><Trees aria-hidden="true" className="size-8" /></div>}
          <span className="absolute left-3 top-3 rounded-full border border-border bg-card/95 px-2.5 py-1 text-[11px] font-semibold">Sample venue</span>
          {turf.supported_sports.length > 1 && <span className="absolute right-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">Football · Cricket</span>}
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-display text-lg font-bold">{turf.name}</h3>
              <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground"><MapPin aria-hidden="true" className="size-3.5 shrink-0" />{turf.neighborhood} · Nashik</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-sm font-bold"><Star aria-hidden="true" className="size-3.5 fill-primary text-primary" />{turf.rating.toFixed(1)}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {turf.facilities.slice(0, 3).map((facility) => <span key={facility} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{facility}</span>)}
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{turf.review_count} sample reviews</span>
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-border pt-3.5">
            <div><span className="font-display text-xl font-bold text-primary">{formatRupees(turf.hourly_price)}</span><span className="ml-1 text-xs text-muted-foreground">/ hour · demo price</span></div>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">View turf <ArrowRight aria-hidden="true" className="size-4" /></span>
          </div>
        </div>
      </button>
    </Card>
  );
}

function Index() {
  const { city, area, sport } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [cityInput, setCityInput] = useState(city);
  const [areaInput, setAreaInput] = useState(area);
  const [activeTurfId, setActiveTurfId] = useState('');
  const [selectedTurf, setSelectedTurf] = useState<Turf | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    setCityInput(city);
    setAreaInput(area);
  }, [city, area]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUserId(data.user?.id ?? null);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const turfQuery = useQuery({
    queryKey: ['turfs', city, area, sport],
    queryFn: async (): Promise<Turf[]> => {
      let request = supabase
        .from('turfs')
        .select('*')
        .eq('is_active', true)
        .order('rating', { ascending: false })
        .limit(50);
      if (city.trim()) request = request.ilike('city', `%${city.trim()}%`);
      if (area.trim()) request = request.ilike('neighborhood', `%${area.trim()}%`);
      if (sport !== 'All') request = request.contains('supported_sports', [sport]);
      const { data, error } = await request;
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const turfs = turfQuery.data ?? [];

  return (
    <>
      <main>
        <section className="relative isolate flex min-h-[360px] items-center overflow-hidden bg-primary md:min-h-[428px]">
          <img
            src="/images/turfbook-evening-pitch.webp"
            alt="Sample Nashik football turf at dusk"
            width={1248}
            height={832}
            fetchPriority="high"
            className="absolute inset-0 -z-10 size-full object-cover object-center"
          />
          <div className="absolute inset-0 -z-10 bg-foreground/60" />
          <div className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-12 sm:px-8 lg:px-12 lg:pb-14">
            <div className="max-w-[740px]">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-foreground/20 px-3 py-1.5 text-xs font-semibold tracking-wide text-primary-foreground">
                <Sparkles aria-hidden="true" className="size-3.5" /> THE GAME STARTS HERE
              </span>
              <h1 className="mt-5 max-w-2xl font-display text-4xl font-bold leading-[1.06] tracking-tight text-primary-foreground sm:text-5xl lg:text-6xl">
                Find your turf.<br />Bring your people.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-primary-foreground/85 sm:text-lg">
                Explore football and cricket spaces around Nashik, check open hours, and get your next game on the calendar.
              </p>
              <div className="mt-6 flex items-center gap-2 text-sm text-primary-foreground/85">
                <MapPin aria-hidden="true" className="size-4" /> Nashik, Maharashtra
                <span aria-hidden="true" className="mx-1 size-1 rounded-full bg-primary-foreground/75" />
                <span>Sample venues · demo availability</span>
              </div>
            </div>
          </div>
        </section>

        <section className="relative z-10 mx-auto -mt-7 w-full max-w-[1440px] px-4 sm:-mt-9 sm:px-7 lg:px-10" aria-label="Search Nashik turfs">
          <Card className="rounded-2xl border border-border bg-card p-4 shadow-lg shadow-foreground/5 sm:p-5">
            <form
              className="grid gap-3 sm:grid-cols-[1fr_1.2fr_auto] sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                void navigate({ search: (previous) => ({ ...previous, city: cityInput.trim() || 'Nashik', area: areaInput.trim() }) });
              }}
            >
              <div>
                <label htmlFor="turf-city" className="mb-1.5 block text-xs font-semibold text-muted-foreground">CITY</label>
                <div className="relative">
                  <MapPin aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
                  <Input id="turf-city" aria-label="City" value={cityInput} onChange={(event) => setCityInput(event.target.value)} placeholder="Nashik" className="h-12 rounded-xl pl-10" />
                </div>
              </div>
              <div>
                <label htmlFor="turf-area" className="mb-1.5 block text-xs font-semibold text-muted-foreground">AREA OR NEIGHBOURHOOD</label>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
                  <Input id="turf-area" aria-label="Area or neighbourhood" value={areaInput} onChange={(event) => setAreaInput(event.target.value)} placeholder="Any neighbourhood" className="h-12 rounded-xl pl-10" />
                </div>
              </div>
              <Button type="submit" size="lg" className="h-12 rounded-xl px-7"><Search aria-hidden="true" className="size-4" />Find turfs</Button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <span className="mr-1 text-xs font-semibold text-muted-foreground">SPORT</span>
              {['All', 'Football', 'Cricket'].map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={sport === value ? 'default' : 'outline'}
                  className="rounded-full px-4"
                  onClick={() => void navigate({ search: (previous) => ({ ...previous, sport: value }) })}
                >{value === 'All' ? 'All sports' : value}</Button>
              ))}
              <span className="ml-auto hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex"><BadgeCheck aria-hidden="true" className="size-4 text-primary" /> Open times come from live availability</span>
            </div>
          </Card>
        </section>

        <section id="available-turfs" className="mx-auto max-w-[1440px] px-4 pb-14 pt-10 sm:px-7 sm:pt-12 lg:px-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">PICK YOUR PLAYING FIELD</p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">Turfs around {city || 'Nashik'}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">Demo listings and prices · sample names, not verified venues</p>
            </div>
            <a href="#turf-map" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">View map <ArrowDown aria-hidden="true" className="size-4" /></a>
          </div>

          <div className="mb-6 flex flex-wrap gap-2" role="note" aria-label="Sample listing notice">
            <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold">DEMO DATA</span>
            <p className="text-xs leading-5 text-muted-foreground">Venue names, coordinates, photos, ratings, prices and listed hours are examples and have not been verified with local businesses.</p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)] lg:gap-8">
            <div className="min-w-0">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold">{turfQuery.isPending ? 'Finding turfs…' : `${turfs.length} sample ${turfs.length === 1 ? 'turf' : 'turfs'}`}</h3>
                <span className="text-xs text-muted-foreground">Prices shown per hour</span>
              </div>
              {turfQuery.isPending ? (
                <div className="grid gap-4 sm:grid-cols-2" aria-label="Loading sample turfs">
                  {[0, 1, 2, 3].map((item) => <div key={item} className="h-[320px] animate-pulse rounded-2xl bg-muted" />)}
                </div>
              ) : turfQuery.isError ? (
                <Card className="rounded-2xl border-border p-8 text-center">
                  <CircleHelp aria-hidden="true" className="mx-auto size-7 text-muted-foreground" />
                  <h3 className="mt-3 font-semibold">Turfs could not be loaded</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Check your connection and try the search again.</p>
                  <Button className="mt-4" variant="outline" onClick={() => void turfQuery.refetch()}>Try again</Button>
                </Card>
              ) : turfs.length ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {turfs.map((turf) => (
                    <TurfCard key={turf.id} turf={turf} highlighted={activeTurfId === turf.id} onSelect={() => { setActiveTurfId(turf.id); setSelectedTurf(turf); }} />
                  ))}
                </div>
              ) : (
                <Card className="rounded-2xl border-dashed border-border p-8 text-center">
                  <Trees aria-hidden="true" className="mx-auto size-8 text-primary" />
                  <h3 className="mt-3 font-display text-lg font-semibold">No demo turfs match this search</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Try Nashik, a different neighbourhood, or All sports.</p>
                  <Button className="mt-4" variant="outline" onClick={() => { setCityInput('Nashik'); setAreaInput(''); void navigate({ search: { city: 'Nashik', area: '', sport: 'All' } }); }}>Clear search</Button>
                </Card>
              )}
              <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                <p>Availability comes from the same booking system. Once another customer reserves a time, that hour disappears from the open times list.</p>
              </div>
            </div>

            <aside id="turf-map" className="min-w-0 lg:sticky lg:top-32 lg:self-start">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold">Explore the map</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">Sample venue locations in Nashik</p>
                </div>
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">{turfs.length} venues</span>
              </div>
              <TurfMap turfs={turfs} activeTurfId={activeTurfId} onSelectTurf={(id) => {
                setActiveTurfId(id);
                const match = turfs.find((turf) => turf.id === id);
                if (match) setSelectedTurf(match);
              }} />
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Map markers and coordinates are demo information. Check a venue’s real address before visiting.</p>
            </aside>
          </div>
        </section>

        <section className="border-y border-border bg-secondary/55">
          <div className="mx-auto grid max-w-[1440px] gap-5 px-4 py-9 sm:grid-cols-3 sm:px-7 lg:px-10">
            <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary"><Search aria-hidden="true" className="size-5" /></span><div><h3 className="font-display font-semibold">Find your fit</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">Explore sample turfs by area and sport.</p></div></div>
            <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary"><CalendarDays aria-hidden="true" className="size-5" /></span><div><h3 className="font-display font-semibold">Pick an open hour</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">Unavailable times disappear as they’re reserved.</p></div></div>
            <div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary"><Trophy aria-hidden="true" className="size-5" /></span><div><h3 className="font-display font-semibold">Plan the next game</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">Keep the booking ID handy while online payment is being set up.</p></div></div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-7 lg:px-10">
        <div className="flex items-center gap-2"><MapPin aria-hidden="true" className="size-4 text-primary" /><span>© {new Date().getFullYear()} TurfBook · Nashik demo</span></div>
        <div className="flex items-center gap-4"><a href="#available-turfs" className="hover:text-foreground">Find turfs</a><span>Sample venue data · Confirm real details with the venue</span></div>
      </footer>

      <TurfBookingDialog
        turf={selectedTurf}
        open={Boolean(selectedTurf)}
        user={null}
        onOpenChange={(open) => { if (!open) setSelectedTurf(null); }}
      />
    </>
  );
}