create table public.workspaces (
 id uuid primary key references auth.users on delete cascade,
 name text not null default 'Personal workspace',
 created_at timestamptz not null default now()
);
create table public.workspace_members (
 workspace uuid references workspaces on delete cascade, member uuid references auth.users on delete cascade,
 created_at timestamptz default now(), primary key(workspace, member)
);
create table public.projects (
 id uuid primary key default gen_random_uuid(), workspace uuid not null references workspaces on delete cascade,
 kind text not null check(kind in ('client','campaign','brief')), parent uuid,
 parent_kind text generated always as (case kind when 'campaign' then 'client' when 'brief' then 'campaign' end) stored,
 name text not null check(length(trim(name)) between 1 and 100),
 archived boolean not null default false, revision int not null default 1,
 payload jsonb not null default '{}' check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=3000000),
 change text not null default 'Created' check(length(change)<=120),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace,id,kind), unique(workspace,id),
 check ((kind='client')=(parent is null)),
 foreign key(workspace,parent,parent_kind) references projects(workspace,id,kind) on delete cascade
);
create index tree on projects(workspace,parent);
create index recent on projects(workspace,updated_at desc);
create table public.brief_versions (
 id uuid primary key default gen_random_uuid(), workspace uuid not null, brief uuid not null,
 revision int not null, author uuid not null, created_at timestamptz not null default now(),
 name text not null, change text not null, payload jsonb not null,
 unique(brief,revision), foreign key(workspace,brief) references projects(workspace,id) on delete cascade
);
create function public.version_project() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_when='BEFORE' then
  new.revision:=case when tg_op='UPDATE' then old.revision+1 else 1 end;
  new.updated_at:=now();
 elsif new.kind='brief' then
  insert into public.brief_versions(workspace,brief,revision,author,name,change,payload)
   values(new.workspace,new.id,new.revision,auth.uid(),new.name,new.change,new.payload);
 end if;
 return new;
end $$;
create trigger stamp before insert or update on projects for each row execute function version_project();
create trigger history after insert or update on projects for each row execute function version_project();

create table public.recordings (
 id uuid primary key default gen_random_uuid(),workspace uuid not null,brief uuid not null,
 ready boolean not null default false,note text not null check(length(note) between 1 and 64),created_at timestamptz default now(),
 unique(brief,note),foreign key(workspace,brief) references projects(workspace,id) on delete cascade
);
create table public.cleanup (id uuid primary key, workspace uuid not null, created_at timestamptz default now());
create function public.queue_cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.cleanup(id,workspace) values(old.id,old.workspace) on conflict do nothing; return old; end $$;
create trigger removed after delete on recordings for each row execute function queue_cleanup();

create table public.usage_events(workspace uuid references auth.users on delete cascade, operation text, window_start timestamptz, hits int not null,primary key(workspace,operation,window_start));
create function public.consume(who uuid, op text, ceiling int) returns boolean language sql security definer set search_path='' as $$
 insert into public.usage_events values(who,op,date_trunc('minute',now()),1)
 on conflict(workspace,operation,window_start) do update set hits=public.usage_events.hits+1 returning hits<=ceiling
$$;
revoke all on function consume(uuid,text,int) from public,anon,authenticated;
grant execute on function consume(uuid,text,int) to service_role;
do $$ declare t text; begin
 foreach t in array array['workspaces','workspace_members','projects','brief_versions','recordings','cleanup','usage_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant select on workspaces,workspace_members,projects,brief_versions,recordings to authenticated;
grant insert(workspace,kind,parent,name,payload,change),update(name,payload,change,archived),delete on projects to authenticated;
create policy personal on workspaces for select to authenticated using(id=auth.uid());
create policy own_membership on workspace_members for select to authenticated using(member=auth.uid());
create policy owner on projects to authenticated using(workspace=auth.uid()) with check(workspace=auth.uid());
create policy versions on brief_versions for select to authenticated using(workspace=auth.uid());
create policy media on recordings for select to authenticated using(workspace=auth.uid());
-- No browser policies on storage.objects. Only the verified server can transfer audio.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('voicebrief','voicebrief',false,10000000,array['audio/wav']);