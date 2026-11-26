create table if not exists public.site_settings (
  id boolean primary key default true check (id),
  display_name text not null default 'you' check (char_length(display_name) <= 28),
  track_choice text not null default 'video' check (track_choice in ('sample', 'video')),
  instagram_handle text not null default '' check (char_length(instagram_handle) <= 30),
  github_handle text not null default '' check (char_length(github_handle) <= 39)
);

insert into public.site_settings (id, display_name, track_choice, instagram_handle, github_handle)
values (true, 'DEV. AKKU KATIYAR', 'video', 'AKKU.NOX', 'your4kku')
on conflict (id) do nothing;

create table if not exists public.site_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.site_settings enable row level security;
alter table public.site_admins enable row level security;

grant usage on schema public to anon, authenticated;
revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;

revoke all on public.site_admins from public, anon, authenticated;

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.site_admins
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_site_admin() from public;
grant execute on function public.is_site_admin() to anon, authenticated;

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Only site admins can update settings" on public.site_settings;
create policy "Only site admins can update settings"
  on public.site_settings
  for update
  to authenticated
  using (public.is_site_admin())
  with check (public.is_site_admin());
