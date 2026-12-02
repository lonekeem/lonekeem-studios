-- v1.9.187: profile_save (SECURITY INVOKER) reads atq_mp.cash_debits for the caller, but authenticated had no SELECT on it,
-- so every cloud save of an existing profile failed with "permission denied for table cash_debits" (HTTP 403). Additive fix:
-- signed-in players may read only their own debit rows. No writes are granted.
grant usage on schema atq_mp to authenticated;
grant select on atq_mp.cash_debits to authenticated;
drop policy if exists cash_debits_read_own on atq_mp.cash_debits;
create policy cash_debits_read_own on atq_mp.cash_debits for select to authenticated using (user_id = auth.uid());
