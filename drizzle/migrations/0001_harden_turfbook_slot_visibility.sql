CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> _user_id THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_booking_for_slot(_slot_id uuid)
RETURNS TABLE (booking_id uuid, booking_status public.booking_status, payment_status public.payment_status, starts_at timestamptz, ends_at timestamptz, amount numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_slot public.turf_slots%ROWTYPE;
  new_booking_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before booking a turf slot.' USING ERRCODE = '42501';
  END IF;

  SELECT s.* INTO target_slot
  FROM public.turf_slots s
  JOIN public.turfs t ON t.id = s.turf_id
  WHERE s.id = _slot_id
    AND s.is_available = true
    AND s.starts_at > now()
    AND t.is_active = true
  FOR UPDATE OF s;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This time is no longer available. Choose another slot.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.turf_slots SET is_available = false WHERE id = target_slot.id;

  INSERT INTO public.bookings (user_id, slot_id, status, payment_status, amount)
  VALUES (auth.uid(), target_slot.id, 'pending_payment', 'pending', target_slot.hourly_price)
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

CREATE OR REPLACE FUNCTION public.cancel_my_booking(_booking_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before cancelling a booking.' USING ERRCODE = '42501';
  END IF;

  SELECT b.* INTO target_booking
  FROM public.bookings b
  WHERE b.id = _booking_id
    AND b.user_id = auth.uid()
    AND b.status IN ('pending_payment', 'confirmed')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.bookings SET status = 'cancelled', updated_at = now() WHERE id = target_booking.id;

  IF target_booking.payment_status IN ('pending', 'failed', 'refunded') THEN
    UPDATE public.turf_slots SET is_available = true
    WHERE id = target_booking.slot_id AND starts_at > now();
  END IF;

  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_my_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_booking(uuid) TO authenticated;

CREATE OR REPLACE VIEW public.available_turf_slots
WITH (security_barrier = true, security_invoker = true)
AS
SELECT s.id, s.turf_id, s.starts_at, s.ends_at, s.hourly_price
FROM public.turf_slots s
JOIN public.turfs t ON t.id = s.turf_id
WHERE s.is_available = true
  AND t.is_active = true
  AND s.starts_at > now();
GRANT SELECT ON public.available_turf_slots TO anon, authenticated;