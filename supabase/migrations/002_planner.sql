-- Optional authenticated snapshot sync. Each workspace is personal.
create table public.planners (
 workspace uuid primary key references public.workspaces(id) on delete cascade,
 revision integer not null default 1 check(revision>0),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=3000000)
);
alter table public.planners enable row level security;
create policy personal_planner on public.planners for all to authenticated using (workspace=auth.uid()) with check(workspace=auth.uid());
grant select,insert,update,delete on public.planners to authenticated;
create function public.advance_planner() returns trigger language plpgsql set search_path='' as $$
begin
 if new.workspace<>old.workspace or new.revision<>old.revision+1 then raise exception 'Stale planner';end if;
 return new;
end $$;
create trigger planner_change before update on public.planners for each row execute function public.advance_planner();
