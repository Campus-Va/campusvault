-- CampusVault database setup for Supabase
-- Run this entire file in Supabase > SQL Editor > New query.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  college text default 'Akatsi College of Education',
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.student_uploads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course text,
  file_name text not null,
  file_path text not null,
  file_url text not null,
  uploader_name text,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course text,
  kind text not null check (kind in ('resource','past')),
  year text,
  file_name text not null,
  file_path text not null,
  file_url text not null,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.student_uploads enable row level security;
alter table public.library_items enable row level security;

-- Create a profile automatically after a student registers.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, college)
  values (new.id, new.raw_user_meta_data->>'full_name',
          coalesce(new.raw_user_meta_data->>'college', 'Akatsi College of Education'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Profiles: signed-in users can read profiles; users can update their own name only.
create policy "Authenticated users can read profiles"
on public.profiles for select to authenticated using (true);
create policy "Users can update own profile"
on public.profiles for update to authenticated using (auth.uid() = id)
with check (auth.uid() = id and role = (select p.role from public.profiles p where p.id = auth.uid()));

-- Student uploads: all registered users can read; users insert as themselves; owner or admin can delete.
create policy "Students can view shared uploads"
on public.student_uploads for select to authenticated using (true);
create policy "Students can share own uploads"
on public.student_uploads for insert to authenticated with check (auth.uid() = user_id);
create policy "Owner or admin can delete student uploads"
on public.student_uploads for delete to authenticated
using (auth.uid() = user_id or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Official library: signed-in students can read; only admins can add, change or delete.
create policy "Students can view library"
on public.library_items for select to authenticated using (true);
create policy "Admins can publish library items"
on public.library_items for insert to authenticated
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "Admins can update library items"
on public.library_items for update to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "Admins can delete library items"
on public.library_items for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Storage bucket for all learning files. Files are readable only to signed-in users.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campus-files', 'campus-files', false, 31457280,
  array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain'])
on conflict (id) do nothing;

create policy "Signed-in users can read campus files"
on storage.objects for select to authenticated
using (bucket_id = 'campus-files');
create policy "Students can upload to their own folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'campus-files' and (storage.foldername(name))[1] = 'student'
  and (storage.foldername(name))[2] = auth.uid()::text);
create policy "Admins can upload official files"
on storage.objects for insert to authenticated
with check (bucket_id = 'campus-files' and (storage.foldername(name))[1] = 'admin'
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "Owners or admins can delete student files"
on storage.objects for delete to authenticated
using (bucket_id = 'campus-files' and (
  ((storage.foldername(name))[1] = 'student' and (storage.foldername(name))[2] = auth.uid()::text)
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
));
create policy "Admins can delete official files"
on storage.objects for delete to authenticated
using (bucket_id = 'campus-files' and (storage.foldername(name))[1] = 'admin'
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- IMPORTANT: After registering your own account, promote it to admin:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR_EMAIL');
