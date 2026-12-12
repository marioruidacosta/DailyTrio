-- Core schema: daily puzzles (server only), per-player attempts, and the Bridge word graph (server only).

create table puzzles (
  date date not null,
  kind text not null check (kind in ('secret_rule', 'glyph', 'bridge')),
  difficulty int not null check (difficulty between 1 and 7),
  public jsonb not null,
  secret jsonb not null,
  created_at timestamptz not null default now(),
  primary key (date, kind)
);

create table attempts (
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  kind text not null,
  practice boolean not null,
  status text not null default 'playing' check (status in ('playing', 'solved', 'failed', 'gave_up')),
  state jsonb not null default '{}',
  hint_used boolean not null default false,
  score int not null default 0 check (score between 0 and 100),
  version int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (user_id, date, kind),
  foreign key (date, kind) references puzzles
);

create table bridge_words (word text primary key);

create table bridge_links (
  a text not null references bridge_words,
  b text not null references bridge_words,
  primary key (a, b),
  check (a < b)
);
create index bridge_links_b_idx on bridge_links (b);

-- RLS on everything. No policy on puzzles or bridge tables: only the service role (which bypasses RLS) reads them.
alter table puzzles enable row level security;
alter table attempts enable row level security;
alter table bridge_words enable row level security;
alter table bridge_links enable row level security;

create policy attempts_select_own on attempts for select to authenticated using (user_id = auth.uid());

-- Belt and braces: Supabase grants table privileges to clients by default; take back everything they do not need.
revoke all on puzzles, bridge_words, bridge_links from anon, authenticated;
revoke all on attempts from anon, authenticated;
grant select on attempts to authenticated;
