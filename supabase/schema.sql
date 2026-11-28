-- eFootball tournament platform schema (tournaments with chat, friendly lobby, contact, coin shop).
-- Run this whole file once in the Supabase SQL Editor of a fresh project.
-- All state changes that matter for fairness go through the functions below,
-- never through direct table writes from the browser.

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (char_length(username) between 3 and 24),
  efootball_id text,
  -- own photo in the avatars bucket; without one the site shows a famous player's photo
  avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  role text not null default 'user' check (role in ('user', 'admin')),
  is_banned boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id),
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '',
  prize text not null default '',
  entry_fee integer not null default 0 check (entry_fee >= 0),
  payment_info text not null default '',
  format text not null default 'knockout' check (format in ('knockout', 'league')),
  max_players integer not null check (max_players in (4, 8, 16, 32, 64)),
  starts_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'ongoing', 'completed')),
  is_official boolean not null default false,
  review_note text,
  winner_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (entry_fee = 0 or char_length(payment_info) > 0),
  -- A league plays every pair once, so it is capped to keep the fixture list sane.
  check (format = 'knockout' or max_players <= 16)
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.profiles (id),
  status text not null check (status in ('pending', 'confirmed', 'rejected')),
  payment_ref text,
  created_at timestamptz not null default now(),
  unique (tournament_id, player_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round integer not null,
  position integer not null,
  player1_id uuid references public.profiles (id),
  player2_id uuid references public.profiles (id),
  score1 integer,
  score2 integer,
  winner_id uuid references public.profiles (id),
  status text not null default 'pending'
    check (status in ('pending', 'ready', 'disputed', 'completed')),
  unique (tournament_id, round, position)
);

create table public.match_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id),
  score1 integer not null,
  score2 integer not null,
  screenshot_path text not null,
  created_at timestamptz not null default now(),
  unique (match_id, reporter_id)
);

-- Open challenges in the public lobby. Scores are optional and count for nothing.
create table public.friendlies (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id),
  opponent_id uuid references public.profiles (id),
  note text not null default '' check (char_length(note) <= 140),
  status text not null default 'open'
    check (status in ('open', 'matched', 'reported', 'completed', 'cancelled')),
  score_creator integer,
  score_opponent integer,
  reported_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  tournament_id uuid,
  match_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index on public.tournaments (status, starts_at);
create index on public.registrations (tournament_id);
create index on public.matches (tournament_id);
create index on public.friendlies (status, created_at);

-- ---------------------------------------------------------------- helpers

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wanted text := nullif(trim(new.raw_user_meta_data ->> 'username'), '');
  fallback text := 'player_' || substr(replace(new.id::text, '-', ''), 1, 10);
begin
  begin
    insert into profiles (id, username) values (new.id, coalesce(wanted, fallback));
  exception when unique_violation or check_violation then
    insert into profiles (id, username) values (new.id, fallback);
  end;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Moves a finished match's winner into the next round, or closes the tournament.
create function public.advance_winner(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  nxt uuid;
begin
  select * into m from matches where id = p_match;
  select id into nxt from matches
    where tournament_id = m.tournament_id and round = m.round + 1 and position = m.position / 2;

  if nxt is null then
    update tournaments set status = 'completed', winner_id = m.winner_id where id = m.tournament_id;
    return;
  end if;

  if m.position % 2 = 0 then
    update matches set player1_id = m.winner_id where id = nxt;
  else
    update matches set player2_id = m.winner_id where id = nxt;
  end if;

  update matches set status = 'ready'
    where id = nxt and status = 'pending' and player1_id is not null and player2_id is not null;
end $$;

-- League table: 3 points for a win, 1 for a draw; ties broken by goal
-- difference, then goals scored.
create function public.league_standings(p_tournament uuid)
returns table (
  player_id uuid, username text, played integer, won integer, drawn integer, lost integer,
  goals_for integer, goals_against integer, points integer
)
language sql stable security definer set search_path = public as $$
  with sides as (
    select player1_id as pid, score1 as gf, score2 as ga
      from matches where tournament_id = p_tournament and status = 'completed'
    union all
    select player2_id, score2, score1
      from matches where tournament_id = p_tournament and status = 'completed'
  )
  select r.player_id, p.username,
         count(s.pid)::integer,
         (count(*) filter (where s.gf > s.ga))::integer,
         (count(*) filter (where s.gf = s.ga))::integer,
         (count(*) filter (where s.gf < s.ga))::integer,
         coalesce(sum(s.gf), 0)::integer,
         coalesce(sum(s.ga), 0)::integer,
         (3 * count(*) filter (where s.gf > s.ga) + count(*) filter (where s.gf = s.ga))::integer
  from registrations r
  join profiles p on p.id = r.player_id
  left join sides s on s.pid = r.player_id
  where r.tournament_id = p_tournament and r.status = 'confirmed'
  group by r.player_id, p.username
  order by 9 desc, coalesce(sum(s.gf), 0) - coalesce(sum(s.ga), 0) desc, 7 desc, p.username;
$$;

create function public.finish_match(p_match uuid, p_score1 integer, p_score2 integer, p_how text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
begin
  update matches
    set score1 = p_score1,
        score2 = p_score2,
        winner_id = case
          when p_score1 > p_score2 then player1_id
          when p_score2 > p_score1 then player2_id
        end,
        status = 'completed'
    where id = p_match
    returning * into m;

  insert into audit_log (actor_id, action, tournament_id, match_id, detail)
    values (auth.uid(), p_how, m.tournament_id, m.id,
            jsonb_build_object('score1', p_score1, 'score2', p_score2));

  if (select format from tournaments where id = m.tournament_id) = 'knockout' then
    perform advance_winner(p_match);
  elsif not exists (
    select 1 from matches where tournament_id = m.tournament_id and status <> 'completed'
  ) then
    update tournaments
      set status = 'completed',
          winner_id = (select player_id from league_standings(m.tournament_id) limit 1)
      where id = m.tournament_id;
  end if;
end $$;

-- ---------------------------------------------------------------- actions

create function public.review_tournament(p_tournament uuid, p_approve boolean, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
begin
  if not is_admin() then raise exception 'শুধু সাইট ওনার এটা করতে পারে'; end if;
  select * into t from tournaments where id = p_tournament for update;
  if not found or t.status <> 'pending' then raise exception 'এই টুর্নামেন্ট রিভিউয়ের অপেক্ষায় নেই'; end if;

  update tournaments
    set status = case when p_approve then 'approved' else 'rejected' end,
        review_note = nullif(trim(p_note), ''),
        is_official = p_approve and exists (select 1 from profiles where id = t.host_id and role = 'admin')
    where id = p_tournament;

  insert into audit_log (actor_id, action, tournament_id, detail)
    values (auth.uid(), case when p_approve then 'tournament_approved' else 'tournament_rejected' end,
            p_tournament, jsonb_build_object('note', p_note));
end $$;

create function public.join_tournament(p_tournament uuid, p_payment_ref text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  me profiles;
  taken integer;
  ref text := nullif(trim(p_payment_ref), '');
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'আগে লগইন করুন'; end if;
  if me.is_banned then raise exception 'আপনার অ্যাকাউন্ট ব্যান করা হয়েছে'; end if;
  if coalesce(trim(me.efootball_id), '') = '' then
    raise exception 'আগে প্রোফাইলে আপনার eFootball User ID দিন';
  end if;

  select * into t from tournaments where id = p_tournament for update;
  if not found or t.status <> 'approved' then raise exception 'এই টুর্নামেন্টে এখন জয়েন করা যাবে না'; end if;

  select count(*) into taken from registrations
    where tournament_id = p_tournament and status <> 'rejected';
  if taken >= t.max_players then raise exception 'টুর্নামেন্ট ফুল হয়ে গেছে'; end if;

  if t.entry_fee > 0 and ref is null then
    raise exception 'এন্ট্রি ফি পাঠিয়ে ট্রানজ্যাকশন আইডি দিন';
  end if;

  insert into registrations (tournament_id, player_id, status, payment_ref)
    values (p_tournament, me.id, case when t.entry_fee = 0 then 'confirmed' else 'pending' end, ref);
exception when unique_violation then
  raise exception 'আপনি আগেই জয়েন করেছেন';
end $$;

-- Payment references are private: only the host and the owner can list them.
create function public.pending_registrations(p_tournament uuid)
returns table (id uuid, username text, efootball_id text, payment_ref text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (is_admin() or exists (
    select 1 from tournaments t where t.id = p_tournament and t.host_id = auth.uid()
  )) then
    raise exception 'অনুমতি নেই';
  end if;

  return query
    select r.id, p.username, p.efootball_id, r.payment_ref
    from registrations r join profiles p on p.id = r.player_id
    where r.tournament_id = p_tournament and r.status = 'pending'
    order by r.created_at;
end $$;

create function public.confirm_registration(p_registration uuid, p_ok boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r registrations;
  t tournaments;
begin
  select * into r from registrations where id = p_registration for update;
  if not found or r.status <> 'pending' then raise exception 'এই রেজিস্ট্রেশন অপেক্ষায় নেই'; end if;
  select * into t from tournaments where id = r.tournament_id;
  if not (t.host_id = auth.uid() or is_admin()) then raise exception 'অনুমতি নেই'; end if;
  if t.status <> 'approved' then raise exception 'টুর্নামেন্ট শুরু হয়ে গেছে'; end if;

  update registrations set status = case when p_ok then 'confirmed' else 'rejected' end
    where id = p_registration;

  insert into audit_log (actor_id, action, tournament_id, detail)
    values (auth.uid(), case when p_ok then 'payment_confirmed' else 'payment_rejected' end,
            t.id, jsonb_build_object('player_id', r.player_id));
end $$;

-- Shuffles confirmed players. Knockout: a single-elimination bracket, where the
-- first matches of round 1 become byes if the count is not a power of two.
-- League: every pair meets once, spread over matchdays (circle method).
create function public.start_tournament(p_tournament uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  players uuid[];
  n integer;
  size integer := 2;
  rounds integer := 1;
  byes integer;
  idx integer := 1;
  m_id uuid;
  slots integer;
begin
  select * into t from tournaments where id = p_tournament for update;
  if not found then raise exception 'টুর্নামেন্ট পাওয়া যায়নি'; end if;
  if not (t.host_id = auth.uid() or is_admin()) then raise exception 'অনুমতি নেই'; end if;
  if t.status <> 'approved' then raise exception 'শুধু approved টুর্নামেন্ট শুরু করা যায়'; end if;

  select array_agg(player_id order by random()) into players
    from registrations where tournament_id = p_tournament and status = 'confirmed';
  n := coalesce(array_length(players, 1), 0);
  if n < 2 then raise exception 'শুরু করতে কমপক্ষে ২ জন কনফার্মড প্লেয়ার লাগবে'; end if;

  if t.format = 'league' then
    if n % 2 = 1 then players := array_append(players, null); end if;
    slots := array_length(players, 1);

    for r in 1..slots - 1 loop
      for i in 1..slots / 2 loop
        if players[i] is not null and players[slots + 1 - i] is not null then
          insert into matches (tournament_id, round, position, player1_id, player2_id, status)
            values (p_tournament, r, i - 1, players[i], players[slots + 1 - i], 'ready');
        end if;
      end loop;
      -- Keep the first player fixed and rotate everyone else one seat.
      players := players[1:1] || players[slots:slots] || players[2:slots - 1];
    end loop;

    update registrations set status = 'rejected'
      where tournament_id = p_tournament and status = 'pending';
    update tournaments set status = 'ongoing' where id = p_tournament;
    insert into audit_log (actor_id, action, tournament_id, detail)
      values (auth.uid(), 'tournament_started', p_tournament, jsonb_build_object('players', n));
    return;
  end if;

  while size < n loop
    size := size * 2;
    rounds := rounds + 1;
  end loop;
  byes := size - n;

  for r in 2..rounds loop
    for i in 0..(size / (1 << r)) - 1 loop
      insert into matches (tournament_id, round, position) values (p_tournament, r, i);
    end loop;
  end loop;

  update registrations set status = 'rejected'
    where tournament_id = p_tournament and status = 'pending';
  update tournaments set status = 'ongoing' where id = p_tournament;

  for i in 0..(size / 2) - 1 loop
    if i < byes then
      insert into matches (tournament_id, round, position, player1_id, winner_id, status)
        values (p_tournament, 1, i, players[idx], players[idx], 'completed')
        returning id into m_id;
      idx := idx + 1;
      perform advance_winner(m_id);
    else
      insert into matches (tournament_id, round, position, player1_id, player2_id, status)
        values (p_tournament, 1, i, players[idx], players[idx + 1], 'ready');
      idx := idx + 2;
    end if;
  end loop;

  insert into audit_log (actor_id, action, tournament_id, detail)
    values (auth.uid(), 'tournament_started', p_tournament, jsonb_build_object('players', n));
end $$;

-- Each player reports the score with a screenshot. Matching reports settle the
-- match automatically; conflicting ones flag it as disputed.
create function public.submit_report(p_match uuid, p_score1 integer, p_score2 integer, p_screenshot text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  other match_reports;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'ম্যাচ পাওয়া যায়নি'; end if;
  if auth.uid() is null or (auth.uid() is distinct from m.player1_id and auth.uid() is distinct from m.player2_id) then
    raise exception 'শুধু এই ম্যাচের প্লেয়ার রেজাল্ট দিতে পারে';
  end if;
  if m.status not in ('ready', 'disputed') then raise exception 'এই ম্যাচে এখন রেজাল্ট দেওয়া যাবে না'; end if;
  if p_score1 not between 0 and 99 or p_score2 not between 0 and 99 then raise exception 'স্কোর ঠিক নেই'; end if;
  if p_score1 = p_score2
     and (select format from tournaments where id = m.tournament_id) = 'knockout' then
    raise exception 'নকআউটে ড্র হয় না। পেনাল্টিসহ ফাইনাল স্কোর দিন';
  end if;
  if coalesce(p_screenshot, '') not like auth.uid()::text || '/%' then
    raise exception 'স্ক্রিনশট আপলোড করুন';
  end if;

  insert into match_reports (match_id, reporter_id, score1, score2, screenshot_path)
    values (p_match, auth.uid(), p_score1, p_score2, p_screenshot)
    on conflict (match_id, reporter_id) do update
      set score1 = excluded.score1, score2 = excluded.score2,
          screenshot_path = excluded.screenshot_path, created_at = now();

  select * into other from match_reports where match_id = p_match and reporter_id <> auth.uid();
  if not found then return 'waiting'; end if;

  if other.score1 = p_score1 and other.score2 = p_score2 then
    perform finish_match(p_match, p_score1, p_score2, 'match_confirmed_by_players');
    return 'completed';
  end if;

  update matches set status = 'disputed' where id = p_match;
  insert into audit_log (actor_id, action, tournament_id, match_id)
    values (auth.uid(), 'match_disputed', m.tournament_id, m.id);
  return 'disputed';
end $$;

-- Host or owner settles a match by hand. A host who is playing in the match
-- cannot rule on it; that goes to the owner.
create function public.resolve_match(p_match uuid, p_score1 integer, p_score2 integer)
returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  t tournaments;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'ম্যাচ পাওয়া যায়নি'; end if;
  select * into t from tournaments where id = m.tournament_id;

  if not is_admin() then
    if auth.uid() is null or t.host_id <> auth.uid() then raise exception 'অনুমতি নেই'; end if;
    if auth.uid() in (m.player1_id, m.player2_id) then
      raise exception 'নিজের ম্যাচের সিদ্ধান্ত নিজে দেওয়া যায় না। সাইট ওনার দেবে';
    end if;
  end if;
  if m.status not in ('ready', 'disputed') then raise exception 'এই ম্যাচ এখন মীমাংসা করা যাবে না'; end if;
  if p_score1 not between 0 and 99 or p_score2 not between 0 and 99 then
    raise exception 'স্কোর ঠিক নেই';
  end if;
  if p_score1 = p_score2 and t.format = 'knockout' then
    raise exception 'নকআউটে ড্র হয় না। পেনাল্টিসহ ফাইনাল স্কোর দিন';
  end if;

  perform finish_match(p_match, p_score1, p_score2, 'match_resolved_by_official');
end $$;

-- ---------------------------------------------------------------- friendlies

create function public.create_friendly(p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  new_id uuid;
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'আগে লগইন করুন'; end if;
  if me.is_banned then raise exception 'আপনার অ্যাকাউন্ট ব্যান করা হয়েছে'; end if;
  if coalesce(trim(me.efootball_id), '') = '' then
    raise exception 'আগে প্রোফাইলে আপনার eFootball User ID দিন';
  end if;
  if exists (select 1 from friendlies where creator_id = me.id and status = 'open'
             and created_at > now() - interval '3 hours') then
    raise exception 'আপনার একটা ম্যাচ রিকোয়েস্ট আগে থেকেই খোলা আছে';
  end if;

  insert into friendlies (creator_id, note) values (me.id, left(trim(coalesce(p_note, '')), 140))
    returning id into new_id;
  return new_id;
end $$;

create function public.accept_friendly(p_friendly uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f friendlies;
  me profiles;
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'আগে লগইন করুন'; end if;
  if me.is_banned then raise exception 'আপনার অ্যাকাউন্ট ব্যান করা হয়েছে'; end if;
  if coalesce(trim(me.efootball_id), '') = '' then
    raise exception 'আগে প্রোফাইলে আপনার eFootball User ID দিন';
  end if;

  select * into f from friendlies where id = p_friendly for update;
  if not found or f.status <> 'open' then raise exception 'এই ম্যাচ আর খোলা নেই'; end if;
  if f.creator_id = me.id then raise exception 'নিজের রিকোয়েস্ট নিজে নেওয়া যায় না'; end if;

  update friendlies set opponent_id = me.id, status = 'matched' where id = p_friendly;
end $$;

create function public.cancel_friendly(p_friendly uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f friendlies;
begin
  select * into f from friendlies where id = p_friendly for update;
  if not found or auth.uid() is null or (auth.uid() is distinct from f.creator_id and auth.uid() is distinct from f.opponent_id) then
    raise exception 'অনুমতি নেই';
  end if;
  if f.status not in ('open', 'matched', 'reported') then raise exception 'এই ম্যাচ বাতিল করা যাবে না'; end if;
  update friendlies set status = 'cancelled' where id = p_friendly;
end $$;

-- One player enters the score; it only counts once the other confirms it.
create function public.report_friendly(p_friendly uuid, p_score_creator integer, p_score_opponent integer)
returns void
language plpgsql security definer set search_path = public as $$
declare
  f friendlies;
begin
  select * into f from friendlies where id = p_friendly for update;
  if not found or auth.uid() is null or (auth.uid() is distinct from f.creator_id and auth.uid() is distinct from f.opponent_id) then
    raise exception 'অনুমতি নেই';
  end if;
  if f.status not in ('matched', 'reported') then raise exception 'এই ম্যাচে এখন স্কোর দেওয়া যাবে না'; end if;
  if p_score_creator not between 0 and 99 or p_score_opponent not between 0 and 99 then
    raise exception 'স্কোর ঠিক নেই';
  end if;

  update friendlies
    set score_creator = p_score_creator, score_opponent = p_score_opponent,
        reported_by = auth.uid(), status = 'reported'
    where id = p_friendly;
end $$;

create function public.confirm_friendly(p_friendly uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f friendlies;
begin
  select * into f from friendlies where id = p_friendly for update;
  if not found or auth.uid() is null or (auth.uid() is distinct from f.creator_id and auth.uid() is distinct from f.opponent_id) then
    raise exception 'অনুমতি নেই';
  end if;
  if f.status <> 'reported' then raise exception 'কনফার্ম করার মতো স্কোর নেই'; end if;
  if f.reported_by = auth.uid() then raise exception 'নিজের দেওয়া স্কোর প্রতিপক্ষ কনফার্ম করবে'; end if;
  update friendlies set status = 'completed' where id = p_friendly;
end $$;

-- Functions are callable by everyone by default; lock that down.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.league_standings(uuid) to anon, authenticated;
grant execute on function
  public.review_tournament(uuid, boolean, text),
  public.join_tournament(uuid, text),
  public.pending_registrations(uuid),
  public.confirm_registration(uuid, boolean),
  public.start_tournament(uuid),
  public.submit_report(uuid, integer, integer, text),
  public.resolve_match(uuid, integer, integer),
  public.create_friendly(text),
  public.accept_friendly(uuid),
  public.cancel_friendly(uuid),
  public.report_friendly(uuid, integer, integer),
  public.confirm_friendly(uuid)
  to authenticated;

-- ---------------------------------------------------------------- row security

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.registrations enable row level security;
alter table public.matches enable row level security;
alter table public.match_reports enable row level security;
alter table public.audit_log enable row level security;
alter table public.friendlies enable row level security;

revoke insert, update, delete on
  public.profiles, public.tournaments, public.registrations,
  public.matches, public.match_reports, public.audit_log, public.friendlies
  from anon, authenticated;

-- Profiles: public to read; a user may change only their name and game ID.
create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and (avatar_path is null or avatar_path like auth.uid()::text || '/%'));
grant update (username, efootball_id) on public.profiles to authenticated;

-- Tournaments: hidden until approved, except from their host and the owner.
create policy "see live tournaments" on public.tournaments for select
  using (status in ('approved', 'ongoing', 'completed') or host_id = auth.uid() or public.is_admin());
create policy "submit tournament for review" on public.tournaments for insert
  with check (
    host_id = auth.uid()
    and status = 'pending'
    and is_official = false
    and winner_id is null
    and review_note is null
    and not exists (select 1 from public.profiles where id = auth.uid() and is_banned)
  );
grant insert on public.tournaments to authenticated;

-- Registrations: public list of who joined, without the payment reference.
revoke select on public.registrations from anon, authenticated;
grant select (id, tournament_id, player_id, status, created_at)
  on public.registrations to anon, authenticated;
create policy "registrations are public" on public.registrations for select using (true);

create policy "matches are public" on public.matches for select using (true);
create policy "reports are public" on public.match_reports for select using (true);
create policy "friendlies are public" on public.friendlies for select using (true);
create policy "audit log is public" on public.audit_log for select using (true);

-- ---------------------------------------------------------------- realtime

alter publication supabase_realtime add table public.matches, public.tournaments, public.friendlies;

-- ---------------------------------------------------------------- screenshots

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('screenshots', 'screenshots', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
  on conflict (id) do nothing;

create policy "upload own screenshots" on storage.objects for insert to authenticated
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- contact and coin shop

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references public.profiles (id),
  name text not null check (char_length(name) between 1 and 80),
  contact text not null check (char_length(contact) between 3 and 120),
  message text not null check (char_length(message) between 5 and 2000),
  created_at timestamptz not null default now()
);

create table public.coin_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 60),
  coins integer not null check (coins > 0),
  price integer not null check (price > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Single row: where buyers send money, and how delivery works.
create table public.shop_settings (
  id boolean primary key default true check (id),
  payment_info text not null default '',
  delivery_info text not null default ''
);
insert into public.shop_settings default values;

-- The order keeps its own copy of title, coins and price, so later edits to a
-- package never change what a buyer already paid for.
create table public.coin_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id),
  package_id uuid references public.coin_packages (id) on delete set null,
  title text not null,
  coins integer not null,
  price integer not null,
  payment_ref text not null,
  status text not null default 'pending' check (status in ('pending', 'delivered', 'rejected')),
  delivery_note text,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index on public.coin_orders (status, created_at);
create index on public.coin_orders (buyer_id);

create function public.place_coin_order(p_package uuid, p_payment_ref text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  pkg coin_packages;
  ref text := nullif(trim(p_payment_ref), '');
  new_id uuid;
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'আগে লগইন করুন'; end if;
  if me.is_banned then raise exception 'আপনার অ্যাকাউন্ট ব্যান করা হয়েছে'; end if;
  if coalesce(trim(me.efootball_id), '') = '' then
    raise exception 'আগে প্রোফাইলে আপনার eFootball User ID দিন';
  end if;
  if ref is null then raise exception 'টাকা পাঠিয়ে ট্রানজ্যাকশন আইডি দিন'; end if;

  select * into pkg from coin_packages where id = p_package and is_active;
  if not found then raise exception 'এই প্যাকেজ এখন পাওয়া যাচ্ছে না'; end if;
  if (select payment_info from shop_settings) = '' then
    raise exception 'দোকান এখনো চালু হয়নি';
  end if;
  if (select count(*) from coin_orders where buyer_id = me.id and status = 'pending') >= 3 then
    raise exception 'আপনার ৩টা অর্ডার যাচাইয়ের অপেক্ষায় আছে। সেগুলো শেষ হলে নতুন অর্ডার দিন';
  end if;

  insert into coin_orders (buyer_id, package_id, title, coins, price, payment_ref)
    values (me.id, pkg.id, pkg.title, pkg.coins, pkg.price, ref)
    returning id into new_id;
  return new_id;
end $$;

create function public.handle_coin_order(p_order uuid, p_deliver boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o coin_orders;
  note text := nullif(trim(p_note), '');
begin
  if not is_admin() then raise exception 'শুধু সাইট ওনার এটা করতে পারে'; end if;
  select * into o from coin_orders where id = p_order for update;
  if not found or o.status <> 'pending' then raise exception 'এই অর্ডার অপেক্ষায় নেই'; end if;
  if note is null then
    raise exception 'ক্রেতার জন্য একটা নোট লিখুন (ডেলিভারির তথ্য বা বাতিলের কারণ)';
  end if;

  update coin_orders
    set status = case when p_deliver then 'delivered' else 'rejected' end,
        delivery_note = note, handled_at = now()
    where id = p_order;
  insert into audit_log (actor_id, action, detail)
    values (auth.uid(), case when p_deliver then 'coin_order_delivered' else 'coin_order_rejected' end,
            jsonb_build_object('order_id', o.id, 'buyer_id', o.buyer_id, 'price', o.price));
end $$;

revoke execute on function public.place_coin_order(uuid, text), public.handle_coin_order(uuid, boolean, text)
  from public, anon;
grant execute on function public.place_coin_order(uuid, text), public.handle_coin_order(uuid, boolean, text)
  to authenticated;

alter table public.contact_messages enable row level security;
alter table public.coin_packages enable row level security;
alter table public.shop_settings enable row level security;
alter table public.coin_orders enable row level security;

revoke insert, update, delete on public.coin_orders, public.shop_settings, public.coin_packages, public.contact_messages
  from anon, authenticated;

-- Anyone can write to us; only the owner reads it.
grant insert on public.contact_messages to anon, authenticated;
create policy "send a message" on public.contact_messages for insert
  with check (sender_id is null or sender_id = auth.uid());
create policy "owner reads messages" on public.contact_messages for select using (public.is_admin());

grant insert, update on public.coin_packages to authenticated;
create policy "see packages on sale" on public.coin_packages for select using (is_active or public.is_admin());
create policy "owner adds packages" on public.coin_packages for insert with check (public.is_admin());
create policy "owner edits packages" on public.coin_packages for update
  using (public.is_admin()) with check (public.is_admin());

grant update on public.shop_settings to authenticated;
create policy "shop settings are public" on public.shop_settings for select using (true);
create policy "owner edits shop settings" on public.shop_settings for update
  using (public.is_admin()) with check (public.is_admin());

-- An order, including its delivery note, is visible only to its buyer and the owner.
create policy "own orders" on public.coin_orders for select using (buyer_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- tournament chat

create table public.tournament_messages (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on public.tournament_messages (tournament_id, created_at);

-- Readers: the host, the owner, and every confirmed player (knocked out or not).
create function public.can_read_chat(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    is_admin()
    or exists (select 1 from tournaments where id = p_tournament and host_id = auth.uid())
    or exists (select 1 from registrations
               where tournament_id = p_tournament and player_id = auth.uid() and status = 'confirmed')
  );
$$;

-- Writers: while the tournament is open or running, the host, the owner, and
-- confirmed players who are still in it. In a knockout, losing a match ends
-- a player's tournament and with it their right to post.
create function public.can_chat(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and not exists (select 1 from profiles where id = auth.uid() and is_banned)
    and exists (select 1 from tournaments where id = p_tournament and status in ('approved', 'ongoing'))
    and (
      is_admin()
      or exists (select 1 from tournaments where id = p_tournament and host_id = auth.uid())
      or (
        exists (select 1 from registrations
                where tournament_id = p_tournament and player_id = auth.uid() and status = 'confirmed')
        and not exists (
          select 1 from matches m join tournaments t on t.id = m.tournament_id
          where m.tournament_id = p_tournament and t.format = 'knockout' and m.status = 'completed'
            and auth.uid() in (m.player1_id, m.player2_id)
            and m.winner_id is not null and m.winner_id <> auth.uid()
        )
      )
    );
$$;

revoke execute on function public.can_read_chat(uuid), public.can_chat(uuid) from public;
grant execute on function public.can_read_chat(uuid), public.can_chat(uuid) to anon, authenticated;

alter table public.tournament_messages enable row level security;
revoke insert, update, delete on public.tournament_messages from anon, authenticated;
grant insert on public.tournament_messages to authenticated;
create policy "read tournament chat" on public.tournament_messages for select
  using (public.can_read_chat(tournament_id));
create policy "post in tournament chat" on public.tournament_messages for insert
  with check (sender_id = auth.uid() and public.can_chat(tournament_id));

alter publication supabase_realtime add table public.tournament_messages;

-- ---------------------------------------------------------------- profile photos

-- A user's own photo, stored in the public "avatars" bucket under their id.
-- Without one, the site shows a famous player's photo on their card.
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
  on conflict (id) do nothing;

create policy "upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "replace own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- player stats

-- Career numbers from tournament matches only (friendlies never count).
-- Rating is a simple card number, 40 to 99: wins and titles push it up,
-- defeats pull it down. Form is the last five results, newest first.
create function public.player_stats(p_username text default null)
returns table (
  player_id uuid, username text, efootball_id text, avatar_path text,
  played integer, won integer, drawn integer, lost integer,
  goals_for integer, goals_against integer, titles integer,
  rating integer, form text[]
)
language sql stable security definer set search_path = public as $$
  with finished as (
    select m.id, m.player1_id, m.player2_id, m.score1, m.score2,
           coalesce((select max(a.created_at) from audit_log a where a.match_id = m.id), now()) as at
    from matches m
    where m.status = 'completed' and m.player1_id is not null and m.player2_id is not null
  ),
  sides as (
    select player1_id as pid, score1 as gf, score2 as ga, at from finished
    union all
    select player2_id, score2, score1, at from finished
  ),
  totals as (
    select p.id, p.username, p.efootball_id, p.avatar_path,
           count(s.pid)::integer as played,
           (count(*) filter (where s.gf > s.ga))::integer as won,
           (count(*) filter (where s.gf = s.ga))::integer as drawn,
           (count(*) filter (where s.gf < s.ga))::integer as lost,
           coalesce(sum(s.gf), 0)::integer as goals_for,
           coalesce(sum(s.ga), 0)::integer as goals_against,
           (select count(*) from tournaments t where t.winner_id = p.id and t.status = 'completed')::integer as titles,
           coalesce((
             select array_agg(r order by at desc) from (
               select case when x.gf > x.ga then 'W' when x.gf = x.ga then 'D' else 'L' end as r, x.at
               from sides x where x.pid = p.id order by x.at desc limit 5
             ) last5
           ), '{}') as form
    from profiles p
    left join sides s on s.pid = p.id
    where p.is_banned = false and (p_username is null or p.username = p_username)
    group by p.id
  )
  select id, username, efootball_id, avatar_path, played, won, drawn, lost, goals_for, goals_against, titles,
         least(99, greatest(40, 50 + won * 3 + drawn - lost * 2 + titles * 8 + (goals_for - goals_against) / 3))::integer,
         form
  from totals
  order by 12 desc, won desc, goals_for - goals_against desc, username;
$$;
revoke execute on function public.player_stats(text) from public;
grant execute on function public.player_stats(text) to anon, authenticated;

-- ---------------------------------------------------------------- owner setup
-- After you sign up on the site, make yourself the owner (run once):
--   update public.profiles set role = 'admin' where username = 'YOUR_USERNAME';
