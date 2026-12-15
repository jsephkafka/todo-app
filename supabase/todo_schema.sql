-- 할 일(To Do) 앱 스키마
-- Supabase 대시보드 > SQL Editor > New query 에 붙여넣고 Run (한 번만)
-- 대시보드용 docs 테이블은 건드리지 않습니다. 각 사용자는 자기 할 일만 보고 고칠 수 있습니다.

create table if not exists public.todo_lists (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null default '제목 없는 목록',
  emoji       text,
  theme       text not null default 'blue',
  sort        text not null default 'custom',
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.todo_tasks (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  list_id     uuid references public.todo_lists(id) on delete cascade,  -- null = 기본 '작업' 목록
  title       text not null default '',
  note        text not null default '',
  done        boolean not null default false,
  done_at     timestamptz,
  important   boolean not null default false,
  my_day      date,             -- 이 날짜의 '오늘 할 일'에 들어 있음
  due         date,             -- 기한
  remind_at   timestamptz,      -- 미리 알림
  repeat      text,             -- daily | weekdays | weekly | monthly | yearly
  steps       jsonb not null default '[]'::jsonb,
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists todo_tasks_user_idx on public.todo_tasks(user_id);
create index if not exists todo_lists_user_idx on public.todo_lists(user_id);

alter table public.todo_lists enable row level security;
alter table public.todo_tasks enable row level security;

drop policy if exists todo_lists_own on public.todo_lists;
create policy todo_lists_own on public.todo_lists for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists todo_tasks_own on public.todo_tasks;
create policy todo_tasks_own on public.todo_tasks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.todo_lists, public.todo_tasks to authenticated;

-- 다른 기기의 변경을 바로 받기 위한 실시간 설정
alter table public.todo_lists replica identity full;
alter table public.todo_tasks replica identity full;
do $$ begin
  begin alter publication supabase_realtime add table public.todo_lists; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.todo_tasks; exception when duplicate_object then null; end;
end $$;
