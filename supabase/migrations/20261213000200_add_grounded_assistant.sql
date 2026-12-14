create extension if not exists vector with schema extensions;

-- Legacy arrays carry no model or provenance. Re-index instead of treating them as compatible.
update public.knowledge_documents set published = false where published;
alter table public.knowledge_documents
  add column category text not null default 'general' check (length(category) between 1 and 60),
  add column version integer not null default 1 check (version > 0),
  add column ingestion_status text not null default 'pending'
    check (ingestion_status in ('pending', 'processing', 'ready', 'failed')),
  add column indexed_model text,
  add column chunk_count integer not null default 0 check (chunk_count between 0 and 48),
  add column archived boolean not null default false,
  add column updated_at timestamptz not null default now(),
  add column ingestion_lease uuid,
  add column ingestion_expires_at timestamptz,
  add constraint knowledge_publish_ready check (
    not published or (ingestion_status = 'ready' and indexed_model is not null and chunk_count > 0 and not archived)
  );

alter table public.knowledge_chunks
  alter column embedding type extensions.vector(1536) using null::extensions.vector,
  add column document_version integer not null default 1 check (document_version > 0),
  add column content_hash text,
  add column embedding_model text,
  add column token_count integer check (token_count between 1 and 400),
  add column search_terms tsvector generated always as (to_tsvector('english', text)) stored;

create index knowledge_chunks_search_terms_idx on public.knowledge_chunks using gin (search_terms);
create index knowledge_chunks_clinic_model_idx on public.knowledge_chunks (clinic_id, embedding_model);

drop policy knowledge_documents_read on public.knowledge_documents;
create policy knowledge_documents_read on public.knowledge_documents for select to authenticated
using (
  (published and ingestion_status = 'ready' and not archived and private.has_clinic_role(clinic_id))
  or private.has_clinic_role(clinic_id, '{staff,admin}')
);

drop policy knowledge_chunks_read on public.knowledge_chunks;
create policy knowledge_chunks_read on public.knowledge_chunks for select to authenticated
using (exists (
  select 1 from public.knowledge_documents d
  where d.clinic_id = knowledge_chunks.clinic_id and d.id = knowledge_chunks.document_id
    and d.version = knowledge_chunks.document_version
    and d.indexed_model = knowledge_chunks.embedding_model
    and d.published and d.ingestion_status = 'ready' and not d.archived
));

create function public.manage_knowledge_document(
  clinic uuid, action text, document uuid, expected_version integer,
  new_title text, new_category text, new_content text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  item public.knowledge_documents%rowtype;
  actor uuid := auth.uid();
begin
  if actor is null or not private.has_clinic_role(clinic, '{staff,admin}') then
    raise exception 'Knowledge access denied' using errcode = '42501';
  end if;
  if action in ('create', 'edit') and (
    coalesce(length(btrim(new_title)), 0) not between 1 and 150
    or coalesce(length(btrim(new_category)), 0) not between 1 and 60
    or coalesce(length(btrim(new_content)), 0) not between 1 and 12000
  ) then
    raise exception 'Invalid knowledge document' using errcode = '22023';
  end if;

  if action = 'create' then
    insert into public.knowledge_documents (clinic_id, title, category, content)
    values (clinic, new_title, new_category, new_content) returning * into item;
  else
    select * into item from public.knowledge_documents
      where clinic_id = clinic and id = document for update;
    if not found then raise exception 'Knowledge document missing' using errcode = 'P0002'; end if;
    if item.archived or item.version is distinct from expected_version then
      raise exception 'Knowledge document changed' using errcode = '40001';
    end if;

    case action
      when 'edit' then
        if (item.title, item.category, item.content) is not distinct from
           (new_title, new_category, new_content) then return item.id; end if;
        update public.knowledge_documents set title = new_title, category = new_category,
          content = new_content, version = version + 1, published = false,
          ingestion_status = 'pending', indexed_model = null, chunk_count = 0, updated_at = now(),
          ingestion_lease = null, ingestion_expires_at = null where id = item.id;
      when 'publish' then
        if item.ingestion_status <> 'ready' then
          raise exception 'Ingest the current version first' using errcode = '40001';
        end if;
        update public.knowledge_documents set published = true, updated_at = now() where id = item.id;
      when 'unpublish' then
        update public.knowledge_documents set published = false, updated_at = now() where id = item.id;
      when 'archive' then
        update public.knowledge_documents set published = false, archived = true, updated_at = now(),
          ingestion_lease = null, ingestion_expires_at = null where id = item.id;
      else raise exception 'Invalid knowledge action' using errcode = '22023';
    end case;
  end if;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
    values (clinic, actor, 'knowledge.' || action, item.id);
  return item.id;
end;
$$;

create function public.claim_knowledge_ingestion(
  clinic uuid, document uuid, expected_version integer, actor uuid, model text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare item public.knowledge_documents%rowtype;
begin
  if not exists (
    select from public.clinic_memberships m
    where m.clinic_id = clinic and m.user_id = actor and m.role in ('staff', 'admin')
  ) then raise exception 'Knowledge access denied' using errcode = '42501'; end if;

  select * into item from public.knowledge_documents
    where clinic_id = clinic and id = document for update;
  if not found then raise exception 'Knowledge document missing' using errcode = 'P0002'; end if;
  if item.archived or item.version is distinct from expected_version
    or (item.ingestion_status = 'processing' and item.ingestion_expires_at > now()) then
    raise exception 'Knowledge unavailable for ingestion' using errcode = '40001';
  end if;
  if item.ingestion_status = 'ready' and item.indexed_model = model then
    return jsonb_build_object('ready', true);
  end if;

  update public.knowledge_documents set ingestion_status = 'processing', published = false,
    ingestion_lease = gen_random_uuid(), ingestion_expires_at = now() + interval '90 seconds',
    updated_at = now() where id = item.id returning * into item;
  insert into public.audit_logs (clinic_id, actor_id, action, entity_id)
    values (clinic, actor, 'knowledge.ingest', item.id);
  return jsonb_build_object('ready', false, 'lease', item.ingestion_lease, 'content', item.content);
end;
$$;

create function public.settle_knowledge_ingestion(
  clinic uuid, document uuid, lease uuid, model text, chunks jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare item public.knowledge_documents%rowtype;
begin
  select * into item from public.knowledge_documents where clinic_id = clinic and id = document
    and ingestion_lease = lease and ingestion_expires_at > now() and not archived for update;
  if not found then return false; end if;

  if chunks is not null and jsonb_typeof(chunks) <> 'null' then
    if jsonb_array_length(chunks) not between 1 and 48 then
      raise exception 'Invalid chunk count' using errcode = '22023';
    end if;
    delete from public.knowledge_chunks where clinic_id = clinic and document_id = document;
    insert into public.knowledge_chunks (
      clinic_id, document_id, chunk_index, text, section_metadata, document_version,
      content_hash, token_count, embedding_model, embedding
    )
    select clinic, document, c.position, c.content, jsonb_build_object('heading', c.heading),
      item.version, c.hash, c.tokens, model, c.embedding::extensions.vector(1536)
    from jsonb_to_recordset(chunks)
      as c(position integer, content text, heading text, hash text, tokens integer, embedding text);
    if exists (select from public.knowledge_chunks c where c.clinic_id = clinic
        and c.document_id = document and (c.embedding is null or extensions.vector_norm(c.embedding) = 0
          or c.content_hash is null or c.token_count is null)) then
      raise exception 'Invalid embedding' using errcode = '22023';
    end if;
  end if;

  update public.knowledge_documents set
    ingestion_status = case when chunks is null or jsonb_typeof(chunks) = 'null' then 'failed' else 'ready' end,
    indexed_model = case when chunks is null or jsonb_typeof(chunks) = 'null' then null else model end,
    chunk_count = coalesce(case when jsonb_typeof(chunks) = 'array' then jsonb_array_length(chunks) end, 0),
    ingestion_lease = null, ingestion_expires_at = null, updated_at = now()
    where id = item.id;
  return true;
end;
$$;

create function public.search_knowledge(
  clinic uuid, model text, query_embedding extensions.vector, candidate_limit integer
) returns table (
  chunk_id uuid, document_id uuid, document_version integer, title text, heading text,
  content text, score double precision
) language sql stable security invoker set search_path = '' as $$
  select c.id, c.document_id, c.document_version, d.title, c.section_metadata->>'heading', c.text,
    1 - (c.embedding operator(extensions.<=>) query_embedding) as score
  from public.knowledge_chunks c join public.knowledge_documents d
    on (d.clinic_id, d.id) = (c.clinic_id, c.document_id)
  where c.clinic_id = clinic and c.embedding_model = model and c.embedding is not null
    and query_embedding is not null and extensions.vector_dims(query_embedding) = 1536
    and extensions.vector_norm(query_embedding) > 0 and private.has_clinic_role(clinic)
    and c.document_version = d.version and d.published and not d.archived
  order by c.embedding operator(extensions.<=>) query_embedding, c.id
  limit least(greatest(coalesce(candidate_limit, 8), 1), 20);
$$;

create function public.search_knowledge_keywords(
  clinic uuid, model text, question text, candidate_limit integer
) returns table (
  chunk_id uuid, document_id uuid, document_version integer, title text, heading text,
  content text, score double precision
) language sql stable security invoker set search_path = '' as $$
  with terms as (
    -- Any normalized term can contribute to rank, including the important term in a question.
    select to_tsquery('english', string_agg(quote_literal(word), ' | ')) as query
    from unnest(tsvector_to_array(to_tsvector('english', left(question, 800)))) as word
  )
  select c.id, c.document_id, c.document_version, d.title, c.section_metadata->>'heading', c.text,
    ts_rank_cd(c.search_terms, terms.query)::double precision as score
  from terms cross join public.knowledge_chunks c join public.knowledge_documents d
    on (d.clinic_id, d.id) = (c.clinic_id, c.document_id)
  where c.clinic_id = clinic and c.embedding_model = model and c.search_terms @@ terms.query
    and private.has_clinic_role(clinic) and c.document_version = d.version and d.published and not d.archived
  order by score desc, c.id
  limit least(greatest(coalesce(candidate_limit, 8), 1), 20);
$$;

create table public.assistant_usage (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  actor_id uuid not null references public.profiles (id),
  operation text not null check (operation in ('chat', 'ingest')),
  created_at timestamptz not null default now(),
  reserved_micro_usd integer not null check (reserved_micro_usd >= 0),
  metrics jsonb
);
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;
grant select, insert, update on public.assistant_usage to service_role;
create index assistant_usage_created_idx on public.assistant_usage (created_at);
create index assistant_usage_actor_idx on public.assistant_usage (actor_id, operation, created_at);

create function public.reserve_assistant_usage(
  clinic uuid, actor uuid, kind text, per_minute integer, reservation integer, daily_budget integer
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare request uuid;
begin
  -- Serialize the rolling quota and application budget across both runtimes.
  perform pg_advisory_xact_lock(22101708);
  if (select count(*) from public.assistant_usage where actor_id = actor and operation = kind
        and created_at > now() - interval '1 minute') >= per_minute
    or (select coalesce(sum(reserved_micro_usd), 0) from public.assistant_usage
          where created_at >= date_trunc('day', now(), 'UTC')) + reservation > daily_budget then
    return null;
  end if;
  insert into public.assistant_usage (clinic_id, actor_id, operation, reserved_micro_usd)
    values (clinic, actor, kind, reservation) returning id into request;
  return request;
end;
$$;

revoke execute on function public.manage_knowledge_document(uuid,text,uuid,integer,text,text,text),
  public.search_knowledge(uuid,text,extensions.vector,integer),
  public.search_knowledge_keywords(uuid,text,text,integer) from public, anon;
grant execute on function public.manage_knowledge_document(uuid,text,uuid,integer,text,text,text),
  public.search_knowledge(uuid,text,extensions.vector,integer),
  public.search_knowledge_keywords(uuid,text,text,integer) to authenticated;
revoke execute on function public.claim_knowledge_ingestion(uuid,uuid,integer,uuid,text),
  public.settle_knowledge_ingestion(uuid,uuid,uuid,text,jsonb),
  public.reserve_assistant_usage(uuid,uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.claim_knowledge_ingestion(uuid,uuid,integer,uuid,text),
  public.settle_knowledge_ingestion(uuid,uuid,uuid,text,jsonb),
  public.reserve_assistant_usage(uuid,uuid,text,integer,integer,integer) to service_role;
