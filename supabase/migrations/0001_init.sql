-- LOT ZERO — initial schema
-- Synthetic demo data only. Tenancy: 'demo' (read-only seed) + 'sess_<uuid>' (writable, purged after 24h).

create extension if not exists pgcrypto;

create type location_type as enum ('farm','cooler','packer','processor','dc','store');
create type cte_type      as enum ('harvest','cool','initial_pack','ship','receive','transform');
create type epcis_type    as enum ('ObjectEvent','TransformationEvent','AggregationEvent');
create type source_format as enum ('x12','csv','fax','whatsapp','manual','seed');
create type lot_role      as enum ('input','output','subject');

create table locations (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  gln         text,
  name        text not null,
  type        location_type not null,
  city        text,
  lat         double precision,
  lng         double precision,
  parent_id   uuid references locations(id)          -- store -> serving DC (for grouping)
);

create table trading_partners (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  name        text not null,
  location_id uuid references locations(id)
);

create table lots (
  tenant_id          text not null,
  tlc                text not null,
  product_name       text not null,
  sku                text,
  gtin               text,
  ftl_category       text,
  source_location_id uuid references locations(id),   -- TLC source
  is_orphan          boolean not null default false,
  created_at         timestamptz not null default now(),
  primary key (tenant_id, tlc)
);

create table ingest_jobs (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  format      source_format not null,
  status      text not null check (status in ('pending','needs_confirmation','done','failed')),
  payload     jsonb,                                   -- pending extraction awaiting confirmation
  errors      jsonb,
  created_at  timestamptz not null default now()
);

create table events (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  cte_type         cte_type not null,
  epcis_type       epcis_type not null,
  event_time       timestamptz not null,
  location_id      uuid not null references locations(id),
  from_location_id uuid references locations(id),
  to_location_id   uuid references locations(id),
  source_format    source_format not null,
  confidence       real not null default 1.0 check (confidence >= 0 and confidence <= 1),
  ingest_job_id    uuid references ingest_jobs(id),
  raw_ref          text
);

create table event_lots (
  event_id   uuid not null references events(id) on delete cascade,
  tenant_id  text not null,
  tlc        text not null,
  role       lot_role not null,
  quantity   numeric not null check (quantity >= 0),
  uom        text not null,
  quantity_lb numeric,                                 -- normalised
  primary key (event_id, tlc, role)
);

create table kdes (
  event_id uuid not null references events(id) on delete cascade,
  key      text not null,
  value    text not null,
  primary key (event_id, key)
);

create table trace_runs (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          text not null,
  root_tlc           text not null,
  direction          text not null check (direction in ('back','forward','both')),
  affected_lots      int not null,
  affected_locations int not null,
  duration_ms        int not null,
  started_at         timestamptz not null default now()
);

create index on events (tenant_id, event_time);
create index on events (tenant_id, cte_type);
create index on event_lots (tenant_id, tlc);
create index on event_lots (event_id);

-- Lot genealogy, derived: in a transform, every input TLC is a parent of every output TLC.
create view lot_edges as
select i.tenant_id, i.tlc as parent_tlc, o.tlc as child_tlc, i.event_id
from event_lots i
join event_lots o on o.event_id = i.event_id and o.role = 'output'
join events e     on e.id = i.event_id and e.cte_type = 'transform'
where i.role = 'input';

-- Tenants visible to a caller: the seed plus their own session.
create or replace function visible_tenants(p_session text)
returns text[] language sql immutable as $$
  select array['demo', coalesce(p_session, 'demo')];
$$;

-- All ancestor lots of p_tlc (including itself). UNION dedupes, so rework cycles terminate.
create or replace function trace_back(p_session text, p_tlc text)
returns table (tlc text, depth int) language sql stable as $$
  with recursive up(tlc, depth) as (
    select p_tlc, 0
    union
    select le.parent_tlc, up.depth + 1
    from up
    join lot_edges le on le.child_tlc = up.tlc
    where le.tenant_id = any (visible_tenants(p_session)) and up.depth < 64
  )
  select tlc, min(depth) from up group by tlc;
$$;

-- All descendant lots of p_tlc (including itself).
create or replace function trace_forward(p_session text, p_tlc text)
returns table (tlc text, depth int) language sql stable as $$
  with recursive down(tlc, depth) as (
    select p_tlc, 0
    union
    select le.child_tlc, down.depth + 1
    from down
    join lot_edges le on le.parent_tlc = down.tlc
    where le.tenant_id = any (visible_tenants(p_session)) and down.depth < 64
  )
  select tlc, min(depth) from down group by tlc;
$$;

-- Every location touched by any of the given lots.
create or replace function locations_for_lots(p_session text, p_tlcs text[])
returns table (location_id uuid, tlc text, cte cte_type, event_time timestamptz, quantity_lb numeric)
language sql stable as $$
  select loc, el.tlc, e.cte_type, e.event_time, el.quantity_lb
  from event_lots el
  join events e on e.id = el.event_id
  cross join lateral (values (e.location_id), (e.from_location_id), (e.to_location_id)) as v(loc)
  where el.tlc = any (p_tlcs)
    and el.tenant_id = any (visible_tenants(p_session))
    and loc is not null;
$$;

-- Mass balance per transform event (pounds).
create view transform_mass_balance as
select e.tenant_id, e.id as event_id, e.event_time,
       sum(el.quantity_lb) filter (where el.role = 'input')  as input_lb,
       sum(el.quantity_lb) filter (where el.role = 'output') as output_lb
from events e
join event_lots el on el.event_id = e.id
where e.cte_type = 'transform'
group by e.tenant_id, e.id, e.event_time;

-- Row-level security. Route handlers use the service role and pass the session explicitly;
-- these policies protect direct anon access.
alter table locations        enable row level security;
alter table trading_partners enable row level security;
alter table lots             enable row level security;
alter table ingest_jobs      enable row level security;
alter table events           enable row level security;
alter table event_lots       enable row level security;
alter table kdes             enable row level security;
alter table trace_runs       enable row level security;

create policy demo_read_locations on locations        for select using (tenant_id = 'demo');
create policy demo_read_partners  on trading_partners for select using (tenant_id = 'demo');
create policy demo_read_lots      on lots             for select using (tenant_id = 'demo');
create policy demo_read_events    on events           for select using (tenant_id = 'demo');
create policy demo_read_eventlots on event_lots       for select using (tenant_id = 'demo');
create policy demo_read_kdes      on kdes             for select using (
  exists (select 1 from events e where e.id = kdes.event_id and e.tenant_id = 'demo'));
-- No anon policies for ingest_jobs / trace_runs: server-side only.
