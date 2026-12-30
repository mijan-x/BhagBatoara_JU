-- Private photos of sample papers. A path is always `<case id>/<file name>`.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function private.can_use_document(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    then private.is_case_member(split_part(p_path, '/', 1)::uuid)
    else false
  end;
$$;
revoke all on function private.can_use_document(text) from public;
grant execute on function private.can_use_document(text) to authenticated;

-- This is the only place where a browser may write directly. There is no rule
-- for changing or deleting, so an uploaded photo stays as it is.
create policy "Members view case documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and private.can_use_document(name));
create policy "Members upload case documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and private.can_use_document(name));

-- An item can only point to a photo from its own case.
alter table public.assets add constraint assets_photo_in_own_case
  check (photo_path is null or photo_path like case_id::text || '/%');
