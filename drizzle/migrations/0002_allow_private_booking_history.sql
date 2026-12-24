DROP POLICY "People can read their own profile" ON public.profiles;
CREATE POLICY "People can read their own profile or admins can support bookings" ON public.profiles
FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins can see all slots and visitors can see active availability" ON public.turf_slots;
CREATE POLICY "Customers can view their reserved slots and admins can manage support" ON public.turf_slots
FOR SELECT TO authenticated
USING (
  (is_available = true AND EXISTS (SELECT 1 FROM public.turfs t WHERE t.id = turf_slots.turf_id AND t.is_active = true))
  OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.slot_id = turf_slots.id AND b.user_id = (select auth.uid()))
  OR (select public.has_role((select auth.uid()), 'admin'))
);