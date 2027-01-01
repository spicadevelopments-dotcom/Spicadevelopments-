-- Enable RLS on internal checkout tables.
-- Browser roles have no schema/table privileges. Checkout RPCs are SECURITY DEFINER
-- functions owned by postgres; do not FORCE RLS, which would block those functions.
ALTER TABLE private.guest_order_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.checkout_rate_limits ENABLE ROW LEVEL SECURITY;

-- Intentionally no policies: direct client access must remain denied.
-- The SECURITY DEFINER checkout functions remain the only access path.