create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  -- bcrypt, so hashes from Supabase Auth keep working
  password_hash text not null,
  created_at timestamptz not null default now(),
  constraint users_email_key unique (email)
);

-- Only hashes of session and reset tokens are stored: a leaked table grants no access.
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);

create table bars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$'),
  label text not null check (char_length(label) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'archived')),
  archived_at timestamptz,
  current_revision_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bars_slug_key unique (slug)
);

create table bar_drafts (
  bar_id uuid primary key references bars(id) on delete cascade,
  config jsonb not null,
  updated_at timestamptz not null default now()
);

create table bar_revisions (
  id uuid primary key default gen_random_uuid(),
  bar_id uuid not null references bars(id) on delete cascade,
  version integer not null check (version > 0),
  config jsonb not null,
  created_at timestamptz not null default now(),
  unique (bar_id, version)
);

alter table bars
  add constraint bars_current_revision_id_fkey
  foreign key (current_revision_id) references bar_revisions(id) on delete set null;

create table slug_redirects (
  old_slug text primary key,
  bar_id uuid not null references bars(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  bar_id uuid not null references bars(id) on delete cascade,
  public_url text not null unique,
  kind text not null check (kind in ('logo', 'category')),
  created_at timestamptz not null default now()
);

create table bar_import_uploads (
  id uuid primary key,
  bar_id uuid not null references bars(id) on delete cascade,
  pathname text not null unique,
  mime_type text not null,
  byte_size integer not null,
  status text not null default 'pending' check (status in ('pending', 'processing')),
  created_at timestamptz not null default now()
);

create table rate_limits (
  key text primary key,
  attempts integer not null,
  window_started_at timestamptz not null
);

create index sessions_user_idx on sessions(user_id);
create index password_resets_user_idx on password_resets(user_id);
create index bars_owner_status_idx on bars(owner_id, status);
create index redirects_bar_idx on slug_redirects(bar_id);
create index assets_bar_idx on assets(bar_id);
create index bar_import_uploads_bar_idx on bar_import_uploads(bar_id);
