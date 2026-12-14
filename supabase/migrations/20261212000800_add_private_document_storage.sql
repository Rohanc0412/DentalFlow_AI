insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('patient-documents', 'patient-documents', false, 10485760,
    array['application/pdf', 'image/png', 'image/jpeg', 'text/plain']),
  ('clinic-knowledge', 'clinic-knowledge', false, 10485760,
    array['application/pdf', 'text/plain'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.documents
  add column original_filename text check (char_length(original_filename) between 1 and 120),
  add column size_bytes integer check (size_bytes between 1 and 10485760),
  add column updated_at timestamptz not null default now(),
  add column upload_key uuid,
  add column content_sha256 text check (content_sha256 ~ '^[0-9a-f]{64}$'),
  add column storage_state text not null default 'ready'
    check (storage_state in ('uploading', 'ready', 'deleting')),
  add unique (clinic_id, patient_id, upload_key),
  add check (upload_key is null or (
    original_filename is not null and size_bytes is not null and content_sha256 is not null
    and storage_path = clinic_id || '/' || patient_id || '/' || id || case content_type
      when 'application/pdf' then '.pdf' when 'image/png' then '.png'
      when 'image/jpeg' then '.jpg' when 'text/plain' then '.txt' else '.invalid' end
    and content_type in ('application/pdf', 'image/png', 'image/jpeg', 'text/plain')
  ));

create index documents_clinic_created_idx on public.documents (clinic_id, created_at desc, id);
create index documents_cleanup_idx on public.documents (updated_at, id)
  where storage_state <> 'ready';
create index audit_logs_document_quota_idx on public.audit_logs (actor_id, action, created_at)
  where action in ('document.upload_started', 'document.download_authorized');

drop policy documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated
using (storage_state = 'ready' and exists (
  select 1 from public.patients p where p.clinic_id = documents.clinic_id and p.id = patient_id
));

-- Authenticated Storage metadata listings retain M03 tenancy. File delivery and writes
-- go through Nitro so callers cannot choose a signing lifetime or bypass validation.
drop policy patient_document_objects_read on storage.objects;
create policy patient_document_objects_read on storage.objects for select to authenticated
using (
  bucket_id = 'patient-documents'
  and (coalesce(storage.operation(), '') = '' or storage.allow_only_operation('object.list'))
  and exists (select 1 from public.documents d where d.storage_path = storage.objects.name)
);

alter table public.document_jobs
  add column failure_code text check (failure_code in ('temporary', 'permanent', 'lease_expired')),
  add column retried_at timestamptz;

create function public.reserve_document_upload(
  target_clinic uuid, actor uuid, request_key uuid, filename text, mime_type text,
  file_bytes integer, file_sha256 text
) returns table (document_id uuid, object_path text, already_uploaded boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid;
  doc public.documents%rowtype;
  new_id uuid := gen_random_uuid();
  extension text;
begin
  -- Lock the owner row to serialize reservation, quota and idempotency checks.
  select p.id into owner_id from public.patients p
  join public.clinic_memberships m on (m.clinic_id, m.user_id) = (p.clinic_id, p.user_id)
  where p.clinic_id = target_clinic and p.user_id = actor and m.role = 'patient'
  for update of p;
  if not found then raise exception using errcode = '42501', message = 'Access denied'; end if;
  select * into doc from public.documents
  where (clinic_id, patient_id, upload_key) = (target_clinic, owner_id, request_key);
  if found then
    if doc.storage_state <> 'ready' or
      (doc.original_filename, doc.content_type, doc.size_bytes, doc.content_sha256)
      is distinct from (filename, mime_type, file_bytes, file_sha256) then
      raise exception using errcode = '23505', message = 'Upload state conflict';
    end if;
    return query select doc.id, doc.storage_path, true;
    return;
  end if;
  extension := case mime_type when 'application/pdf' then '.pdf' when 'image/png' then '.png'
    when 'image/jpeg' then '.jpg' when 'text/plain' then '.txt' end;
  if extension is null or request_key is null or filename is null or
    file_bytes is null or file_sha256 is null then
    raise exception using errcode = '22023', message = 'Invalid upload metadata';
  end if;
  if (select count(*) from public.documents
      where clinic_id = target_clinic and patient_id = owner_id) >= 20
    or (select count(*) from public.audit_logs where clinic_id = target_clinic
      and actor_id = actor and action = 'document.upload_started'
      and created_at > now() - interval '1 hour') >= 20 then
    raise exception using errcode = '54000', message = 'Document limit reached';
  end if;
  insert into public.documents (
    id, clinic_id, patient_id, storage_path, original_filename, content_type,
    size_bytes, content_sha256, upload_key, storage_state
  ) values (
    new_id, target_clinic, owner_id, target_clinic || '/' || owner_id || '/' || new_id || extension,
    filename, mime_type, file_bytes, file_sha256, request_key, 'uploading'
  ) returning * into doc;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, actor, 'document.upload_started', doc.id);
  return query select doc.id, doc.storage_path, false;
end;
$$;

create function public.finalize_document_upload(target_document uuid, actor uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare doc public.documents%rowtype;
begin
  select d.* into doc from public.documents d
  join public.patients p on (p.clinic_id, p.id) = (d.clinic_id, d.patient_id)
  join public.clinic_memberships m on (m.clinic_id, m.user_id) = (p.clinic_id, p.user_id)
  where d.id = target_document and p.user_id = actor and m.role = 'patient'
  for update of d;
  if not found or doc.storage_state = 'deleting' then
    raise exception using errcode = 'P0002', message = 'Upload unavailable';
  end if;
  if doc.storage_state = 'ready' then return doc.id; end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'patient-documents'
      and o.name = doc.storage_path and o.metadata ->> 'size' = doc.size_bytes::text
      and o.metadata ->> 'mimetype' = doc.content_type
  ) then
    raise exception using errcode = 'P0002', message = 'Object unavailable';
  end if;
  insert into public.document_jobs (clinic_id, document_id, idempotency_key)
  values (doc.clinic_id, doc.id, 'document:' || doc.id);
  update public.documents set storage_state = 'ready', updated_at = now() where id = doc.id;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (doc.clinic_id, actor, 'document.uploaded', doc.id);
  return doc.id;
end;
$$;

create function public.authorize_document_download(target_clinic uuid, target_document uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare object_path text;
begin
  select d.storage_path into object_path from public.documents d
  join public.patients p on (p.clinic_id, p.id) = (d.clinic_id, d.patient_id)
  where d.clinic_id = target_clinic and d.id = target_document and d.storage_state = 'ready'
    and (private.has_clinic_role(target_clinic, '{staff,admin}')
      or (private.has_clinic_role(target_clinic, '{patient}') and p.user_id = auth.uid()));
  if not found then raise exception using errcode = 'P0002', message = 'Document unavailable'; end if;
  -- The RPC is callable directly, so enforce its audit-write limit independently of Nitro.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 6));
  if (select count(*) from public.audit_logs where actor_id = auth.uid()
      and action = 'document.download_authorized'
      and created_at > now() - interval '1 minute') >= 60 then
    raise exception using errcode = '54000', message = 'Document link limit reached';
  end if;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, auth.uid(), 'document.download_authorized', target_document);
  return object_path;
end;
$$;

create function public.request_document_deletion(target_clinic uuid, target_document uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  doc public.documents%rowtype;
  job public.document_jobs%rowtype;
begin
  -- All operations that touch both records lock the job before the document.
  select * into job from public.document_jobs
    where (clinic_id, document_id) = (target_clinic, target_document)
    order by created_at desc limit 1 for update;
  select d.* into doc from public.documents d
  join public.patients p on (p.clinic_id, p.id) = (d.clinic_id, d.patient_id)
  where (d.clinic_id, d.id) = (target_clinic, target_document)
    and p.user_id = auth.uid() and private.has_clinic_role(target_clinic, '{patient}')
    and d.storage_state in ('ready', 'deleting') and d.upload_key is not null
  for update of d;
  if not found then raise exception using errcode = 'P0002', message = 'Document unavailable'; end if;
  if doc.storage_state = 'deleting' then return doc.storage_path; end if;
  if not coalesce((job.status = 'pending' and job.attempts = 0) or job.status = 'failed', false)
    or exists (select 1 from public.ai_extractions where (clinic_id, document_id) = (target_clinic, doc.id))
  then raise exception using errcode = '23505', message = 'Document cannot be deleted'; end if;
  update public.documents set storage_state = 'deleting', updated_at = now() where id = doc.id;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
  values (target_clinic, auth.uid(), 'document.deletion_requested', doc.id);
  return doc.storage_path;
end;
$$;

create function public.document_cleanup_batch(target_document uuid default null)
returns table (document_id uuid, object_path text)
language sql security invoker set search_path = '' as $$
  with due as (
    select id from public.documents
    where upload_key is not null and (target_document is null or id = target_document) and (
      storage_state = 'deleting' or
      (storage_state = 'uploading' and updated_at < now() - interval '15 minutes')
    )
    order by updated_at, id limit 20 for update skip locked
  )
  update public.documents d set storage_state = 'deleting', updated_at = now()
  from due where d.id = due.id returning d.id, d.storage_path;
$$;

create function public.purge_deleted_document(target_document uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare doc public.documents%rowtype;
begin
  perform 1 from public.document_jobs where document_id = target_document for update;
  select * into doc from public.documents where id = target_document
    and storage_state = 'deleting' and upload_key is not null for update;
  if not found then return; end if;
  if exists (select 1 from storage.objects
    where bucket_id = 'patient-documents' and name = doc.storage_path
  ) then raise exception using errcode = '23505', message = 'Object removal pending'; end if;
  delete from public.document_jobs where document_id = doc.id;
  delete from public.documents where id = doc.id;
end;
$$;

revoke execute on function
  public.reserve_document_upload(uuid, uuid, uuid, text, text, integer, text),
  public.finalize_document_upload(uuid, uuid), public.document_cleanup_batch(uuid),
  public.purge_deleted_document(uuid) from public, anon, authenticated;
grant execute on function
  public.reserve_document_upload(uuid, uuid, uuid, text, text, integer, text),
  public.finalize_document_upload(uuid, uuid), public.document_cleanup_batch(uuid),
  public.purge_deleted_document(uuid) to service_role;

revoke execute on function public.authorize_document_download(uuid, uuid),
  public.request_document_deletion(uuid, uuid) from public, anon;
grant execute on function public.authorize_document_download(uuid, uuid),
  public.request_document_deletion(uuid, uuid) to authenticated;
