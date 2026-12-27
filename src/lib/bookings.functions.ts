import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { notifyOwner } from '@lovable.dev/email-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const slotSchema = z.object({ slotId: z.string().uuid() });

export const createBookingRequest = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => slotSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: bookings, error } = await context.supabase.rpc('create_booking_for_slot', {
      _slot_id: data.slotId,
    });

    if (error) {
      if (error.code === 'P0001') {
        return { ok: false as const, message: error.message };
      }
      throw new Error(error.message);
    }

    const booking = bookings[0];
    if (!booking) {
      throw new Error('We could not confirm this booking request. Please try again.');
    }

    const start = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(booking.starts_at));

    await notifyOwner(
      {
        subject: 'New TurfBook booking request',
        text: [
          'A customer has reserved a Nashik turf time on TurfBook.',
          `Booking ID: ${booking.booking_id}`,
          `Start time: ${start} (IST)`,
          `Amount due: ₹${booking.amount}`,
          'Payment status: pending — no payment was collected.',
        ].join('\n'),
      },
      {
        apiKey: process.env['LOVABLE_API_KEY'],
        idempotencyKey: `turfbook-booking-${booking.booking_id}`,
      },
    );

    return { ok: true as const, ...booking };
  });
