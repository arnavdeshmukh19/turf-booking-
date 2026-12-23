CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.booking_status AS ENUM ('pending_payment', 'confirmed', 'cancelled');
CREATE TYPE public.payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'Turf player',
  phone text,
  avatar_url text,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
CREATE POLICY "People can read their own profile" ON public.profiles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "People can create their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "People can update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.user_roles TO authenticated;
CREATE POLICY "People can read their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE FUNCTION public.handle_turfbook_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'display_name'), ''), NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''), 'Turf player'),
    NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'phone'), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  IF LOWER(COALESCE(NEW.email, '')) = 'deshmukharnav82@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_turfbook_signup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created_turfbook
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_turfbook_signup();

CREATE TABLE public.turfs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  address text NOT NULL,
  neighborhood text NOT NULL,
  city text NOT NULL DEFAULT 'Nashik',
  state text NOT NULL DEFAULT 'Maharashtra',
  country text NOT NULL DEFAULT 'India',
  latitude double precision,
  longitude double precision,
  supported_sports text[] NOT NULL DEFAULT '{}',
  facilities text[] NOT NULL DEFAULT '{}',
  photo_urls text[] NOT NULL DEFAULT '{}',
  hourly_price numeric(10,2) NOT NULL DEFAULT 0,
  rating numeric(2,1) NOT NULL DEFAULT 0,
  review_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT false,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT turfs_hourly_price_positive CHECK (hourly_price >= 0),
  CONSTRAINT turfs_rating_valid CHECK (rating >= 0 AND rating <= 5),
  CONSTRAINT turfs_review_count_nonnegative CHECK (review_count >= 0),
  CONSTRAINT turfs_latitude_valid CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  CONSTRAINT turfs_longitude_valid CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180))
);
CREATE INDEX turfs_active_city_neighborhood_idx ON public.turfs (city, neighborhood) WHERE is_active = true;
ALTER TABLE public.turfs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.turfs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.turfs TO authenticated;
CREATE POLICY "Visitors can browse active turfs" ON public.turfs FOR SELECT TO anon USING (is_active = true);
CREATE POLICY "People can browse active turfs and admins can see all" ON public.turfs FOR SELECT TO authenticated USING (is_active = true OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can add turfs" ON public.turfs FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can edit turfs" ON public.turfs FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can remove turfs" ON public.turfs FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.turf_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turf_id uuid NOT NULL REFERENCES public.turfs (id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  hourly_price numeric(10,2) NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT turf_slots_time_order CHECK (ends_at > starts_at),
  CONSTRAINT turf_slots_hourly_price_nonnegative CHECK (hourly_price >= 0),
  UNIQUE (turf_id, starts_at)
);
CREATE INDEX turf_slots_turf_starts_idx ON public.turf_slots (turf_id, starts_at);
ALTER TABLE public.turf_slots ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.turf_slots TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.turf_slots TO authenticated;
CREATE POLICY "Visitors can see bookable slots on active turfs" ON public.turf_slots FOR SELECT TO anon USING (is_available = true AND EXISTS (SELECT 1 FROM public.turfs t WHERE t.id = turf_slots.turf_id AND t.is_active = true));
CREATE POLICY "Admins can see all slots and visitors can see active availability" ON public.turf_slots FOR SELECT TO authenticated USING ((is_available = true AND EXISTS (SELECT 1 FROM public.turfs t WHERE t.id = turf_slots.turf_id AND t.is_active = true)) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can add turf slots" ON public.turf_slots FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can edit turf slots" ON public.turf_slots FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can remove turf slots" ON public.turf_slots FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (user_id) ON DELETE CASCADE,
  slot_id uuid NOT NULL REFERENCES public.turf_slots (id) ON DELETE RESTRICT,
  status public.booking_status NOT NULL DEFAULT 'pending_payment',
  payment_status public.payment_status NOT NULL DEFAULT 'pending',
  payment_provider text,
  payment_reference text,
  payment_verified_at timestamptz,
  amount numeric(10,2) NOT NULL,
  customer_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_amount_nonnegative CHECK (amount >= 0)
);
CREATE UNIQUE INDEX bookings_one_active_per_slot_idx ON public.bookings (slot_id) WHERE status IN ('pending_payment', 'confirmed');
CREATE INDEX bookings_user_created_idx ON public.bookings (user_id, created_at DESC);
CREATE INDEX bookings_slot_id_idx ON public.bookings (slot_id);
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.bookings TO authenticated;
CREATE POLICY "Customers can see their bookings and admins can manage support" ON public.bookings FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

CREATE FUNCTION public.prevent_unverified_payment_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Payment status can only change after server-side payment verification.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.prevent_unverified_payment_status_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER bookings_payment_requires_server_verification
BEFORE UPDATE OF payment_status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.prevent_unverified_payment_status_change();

CREATE FUNCTION public.create_booking_for_slot(_slot_id uuid)
RETURNS TABLE (booking_id uuid, booking_status public.booking_status, payment_status public.payment_status, starts_at timestamptz, ends_at timestamptz, amount numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_booking_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before booking a turf slot.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.bookings (user_id, slot_id, status, payment_status, amount)
  SELECT auth.uid(), s.id, 'pending_payment', 'pending', s.hourly_price
  FROM public.turf_slots s
  JOIN public.turfs t ON t.id = s.turf_id
  WHERE s.id = _slot_id
    AND s.is_available = true
    AND s.starts_at > now()
    AND t.is_active = true
  ON CONFLICT (slot_id) WHERE status IN ('pending_payment', 'confirmed') DO NOTHING
  RETURNING id INTO new_booking_id;

  IF new_booking_id IS NULL THEN
    RAISE EXCEPTION 'This time is no longer available. Choose another slot.' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
    SELECT b.id, b.status, b.payment_status, s.starts_at, s.ends_at, b.amount
    FROM public.bookings b
    JOIN public.turf_slots s ON s.id = b.slot_id
    WHERE b.id = new_booking_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_booking_for_slot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking_for_slot(uuid) TO authenticated;

CREATE FUNCTION public.cancel_my_booking(_booking_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before cancelling a booking.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled', updated_at = now()
  WHERE id = _booking_id
    AND user_id = auth.uid()
    AND status IN ('pending_payment', 'confirmed');
  GET DIAGNOSTICS changed_count = ROW_COUNT;
  RETURN changed_count = 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_my_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_booking(uuid) TO authenticated;

CREATE VIEW public.available_turf_slots WITH (security_barrier = true) AS
SELECT s.id, s.turf_id, s.starts_at, s.ends_at, s.hourly_price
FROM public.turf_slots s
JOIN public.turfs t ON t.id = s.turf_id
WHERE s.is_available = true
  AND t.is_active = true
  AND s.starts_at > now()
  AND NOT EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.slot_id = s.id AND b.status IN ('pending_payment', 'confirmed')
  );
GRANT SELECT ON public.available_turf_slots TO anon, authenticated;

INSERT INTO public.turfs (slug, name, description, address, neighborhood, latitude, longitude, supported_sports, facilities, photo_urls, hourly_price, rating, review_count, is_active, is_sample)
VALUES
  ('greenfield-box-arena', 'Greenfield Box Arena', 'A bright, well-kept neighbourhood ground for five-a-side games and friendly cricket sessions.', 'College Road · Approximate demo location', 'College Road', 19.9975, 73.7898, ARRAY['Football', 'Cricket'], ARRAY['Floodlights', 'Changing rooms', 'Parking', 'Drinking water'], ARRAY['/images/turfbook-evening-pitch.png'], 900, 4.8, 126, true, true),
  ('rallypoint-cricket-turf', 'RallyPoint Cricket Turf', 'Tidy cricket practice and match turf with net lanes and a shaded waiting area.', 'Gangapur Road · Approximate demo location', 'Gangapur Road', 20.0130, 73.7770, ARRAY['Cricket'], ARRAY['Cricket nets', 'Changing rooms', 'Drinking water'], ARRAY['/images/turfbook-cricket-ground.png'], 800, 4.7, 94, true, true),
  ('playhouse-five-a-side', 'Playhouse 5-a-side', 'A compact evening-ready football ground with comfortable space for teams to warm up.', 'Indira Nagar · Approximate demo location', 'Indira Nagar', 19.9650, 73.8400, ARRAY['Football'], ARRAY['Floodlights', 'Parking', 'First aid', 'Seating'], ARRAY['/images/turfbook-football-turf.png'], 1100, 4.9, 181, true, true),
  ('northside-turf-club', 'Northside Turf Club', 'A flexible, family-friendly playing space set up for both football and casual cricket.', 'Nashik Road · Approximate demo location', 'Nashik Road', 19.9920, 73.8190, ARRAY['Football', 'Cricket'], ARRAY['Floodlights', 'Parking', 'Drinking water'], ARRAY['/images/turfbook-evening-pitch.png'], 950, 4.6, 73, true, true);

INSERT INTO public.turf_slots (turf_id, starts_at, ends_at, hourly_price, is_available)
SELECT t.id,
       ((d.day_value::date::timestamp + make_interval(hours => hour_value)) AT TIME ZONE 'Asia/Kolkata'),
       ((d.day_value::date::timestamp + make_interval(hours => hour_value + 1)) AT TIME ZONE 'Asia/Kolkata'),
       t.hourly_price,
       true
FROM public.turfs t
CROSS JOIN generate_series(current_date, current_date + 13, interval '1 day') AS d(day_value)
CROSS JOIN generate_series(7, 22) AS h(hour_value)
WHERE t.is_sample = true;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'
FROM auth.users u
WHERE LOWER(COALESCE(u.email, '')) = 'deshmukharnav82@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;