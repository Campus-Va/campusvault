-- CampusVault compatibility migration for the project already configured in Supabase.
-- This adds the two tables used by the CampusVault website and connects them
-- to the existing private bucket: campusvault-files.
-- Run once in Supabase SQL Editor. Safe to re-run.

create table if not exists public.student_uploads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course text,
  file_name text not null,
  file_path text not null,
  file_url text,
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
  file_url text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.student_uploads enable row level security;
alter table public.library_items enable row level security;

grant select, insert, delete on public.student_uploads to authenticated;
grant select, insert, update, delete on public.library_items to authenticated;

drop policy if exists "CampusVault students read shared uploads" on public.student_uploads;
create policy "CampusVault students read shared uploads"
on public.student_uploads for select to authenticated using (true);

drop policy if exists "CampusVault students insert own uploads" on public.student_uploads;
create policy "CampusVault students insert own uploads"
on public.student_uploads for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "CampusVault owner or admin delete uploads" on public.student_uploads;
create policy "CampusVault owner or admin delete uploads"
on public.student_uploads for delete to authenticated
using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "CampusVault students read library" on public.library_items;
create policy "CampusVault students read library"
on public.library_items for select to authenticated using (true);

drop policy if exists "CampusVault admins publish library" on public.library_items;
create policy "CampusVault admins publish library"
on public.library_items for insert to authenticated
with check (public.is_admin() and uploaded_by = (select auth.uid()));

drop policy if exists "CampusVault admins update library" on public.library_items;
create policy "CampusVault admins update library"
on public.library_items for update to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "CampusVault admins delete library" on public.library_items;
create policy "CampusVault admins delete library"
on public.library_items for delete to authenticated
using (public.is_admin());

-- Storage reads are allowed only for signed-in users and only when the object
-- is referenced by a row in one of the CampusVault tables.
drop policy if exists "CampusVault app read referenced files" on storage.objects;
create policy "CampusVault app read referenced files"
on storage.objects for select to authenticated
using (
  bucket_id = 'campusvault-files'
  and (
    exists (select 1 from public.student_uploads su where su.file_path = storage.objects.name)
    or exists (select 1 from public.library_items li where li.file_path = storage.objects.name)
  )
);

-- Student upload path format: student/<auth-user-id>/<filename>
drop policy if exists "CampusVault app student upload path" on storage.objects;
create policy "CampusVault app student upload path"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'campusvault-files'
  and (storage.foldername(name))[1] = 'student'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

-- Administrator upload path format: admin/<resource-or-past>/<filename>
drop policy if exists "CampusVault app admin upload path" on storage.objects;
create policy "CampusVault app admin upload path"
on storage.objects for insert to authenticated
with check (bucket_id = 'campusvault-files' and public.is_admin());

-- A student may delete their own student-folder object; admins may delete any object.
drop policy if exists "CampusVault app owner or admin delete file" on storage.objects;
create policy "CampusVault app owner or admin delete file"
on storage.objects for delete to authenticated
using (
  bucket_id = 'campusvault-files'
  and (
    public.is_admin()
    or ((storage.foldername(name))[1] = 'student'
        and (storage.foldername(name))[2] = (select auth.uid())::text)
  )
);
