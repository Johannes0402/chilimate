-- Allow Nicaraguan Córdoba (NIO) on ledger + contributions; store FX as córdobas per 1 USD.
alter table transactions drop constraint if exists transactions_currency_check;
alter table transactions
  add constraint transactions_currency_check check (currency in ('USD', 'EUR', 'NIO'));

alter table contributions drop constraint if exists contributions_currency_check;
alter table contributions
  add constraint contributions_currency_check check (currency in ('USD', 'EUR', 'NIO'));

-- More precision for small USD-per-córdoba multipliers stored on the row.
alter table transactions
  alter column fx_rate type numeric(14, 8);

insert into settings (key, value) values
  ('fx_nio_per_usd', '36.6243')
on conflict (key) do nothing;
