
create extension if not exists vector;
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  university text,
  branch text,
  year text,
  timezone text not null default 'UTC',
  telegram_chat_id text,
  google_calendar_connected boolean not null default false,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "p_select" on public.profiles for select using (auth.uid() = id);
create policy "p_update" on public.profiles for update using (auth.uid() = id);
create policy "p_insert" on public.profiles for insert with check (auth.uid() = id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  filename text not null,
  storage_path text,
  file_type text,
  file_size bigint,
  subject text,
  doc_kind text,
  ai_summary text,
  status text not null default 'ready',
  raw_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_user_idx on public.documents(user_id, created_at desc);
grant select, insert, update, delete on public.documents to authenticated;
grant all on public.documents to service_role;
alter table public.documents enable row level security;
create policy "d_all" on public.documents for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding vector(1536),
  created_at timestamptz not null default now()
);
create index document_chunks_user_idx on public.document_chunks(user_id);
create index document_chunks_doc_idx on public.document_chunks(document_id);
create index document_chunks_embedding_idx on public.document_chunks using hnsw (embedding vector_cosine_ops);
grant select, insert, update, delete on public.document_chunks to authenticated;
grant all on public.document_chunks to service_role;
alter table public.document_chunks enable row level security;
create policy "c_all" on public.document_chunks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  title text not null,
  subject text,
  kind text not null default 'assignment',
  due_at timestamptz not null,
  priority text not null default 'medium',
  estimated_hours numeric default 2,
  description text,
  completed boolean not null default false,
  google_event_id text,
  created_at timestamptz not null default now()
);
create index deadlines_user_due_idx on public.deadlines(user_id, due_at);
grant select, insert, update, delete on public.deadlines to authenticated;
grant all on public.deadlines to service_role;
alter table public.deadlines enable row level security;
create policy "dl_all" on public.deadlines for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.study_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deadline_id uuid not null references public.deadlines(id) on delete cascade,
  day_index int not null,
  scheduled_date date not null,
  title text not null,
  description text,
  hours numeric default 1,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index study_plan_user_idx on public.study_plan_items(user_id, scheduled_date);
grant select, insert, update, delete on public.study_plan_items to authenticated;
grant all on public.study_plan_items to service_role;
alter table public.study_plan_items enable row level security;
create policy "sp_all" on public.study_plan_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  subject text,
  priority text not null default 'medium',
  status text not null default 'pending',
  deadline timestamptz,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index tasks_user_status_idx on public.tasks(user_id, status);
grant select, insert, update, delete on public.tasks to authenticated;
grant all on public.tasks to service_role;
alter table public.tasks enable row level security;
create policy "t_all" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ai_insights_user_idx on public.ai_insights(user_id, created_at desc);
grant select, insert, update, delete on public.ai_insights to authenticated;
grant all on public.ai_insights to service_role;
alter table public.ai_insights enable row level security;
create policy "ins_all" on public.ai_insights for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  content text not null,
  citations jsonb default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index chat_messages_user_idx on public.chat_messages(user_id, created_at);
grant select, insert, update, delete on public.chat_messages to authenticated;
grant all on public.chat_messages to service_role;
alter table public.chat_messages enable row level security;
create policy "cm_all" on public.chat_messages for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_log_user_idx on public.activity_log(user_id, created_at desc);
grant select, insert, update, delete on public.activity_log to authenticated;
grant all on public.activity_log to service_role;
alter table public.activity_log enable row level security;
create policy "al_all" on public.activity_log for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_documents_updated before update on public.documents for each row execute function public.set_updated_at();
create trigger trg_tasks_updated before update on public.tasks for each row execute function public.set_updated_at();

create or replace function public.match_document_chunks(
  p_user_id uuid,
  query_embedding vector(1536),
  match_count int default 6
)
returns table (id uuid, document_id uuid, chunk_index int, content text, similarity float, document_title text)
language sql stable security definer set search_path = public as $$
  select c.id, c.document_id, c.chunk_index, c.content,
         1 - (c.embedding <=> query_embedding) as similarity,
         d.title as document_title
  from public.document_chunks c
  join public.documents d on d.id = c.document_id
  where c.user_id = p_user_id and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
grant execute on function public.match_document_chunks(uuid, vector, int) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
