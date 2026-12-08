-- FixDesk Phase 5B (parts 4-5): new payment methods.
-- Kept in its own migration: a new enum value cannot be used in the same
-- transaction that adds it.
--   omari    Old Mutual O'mari wallet
--   pesepay  online payment through the shop's own Pesepay account
alter type public.payment_method add value if not exists 'omari';
alter type public.payment_method add value if not exists 'pesepay';
