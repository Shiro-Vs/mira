-- ============================================================
-- Migración 002: Color e ícono minimalista por espacio/grupo
-- Ejecuta este script en Supabase -> SQL Editor -> New query
-- ============================================================

alter table public.spaces
  add column if not exists color text not null default 'coral',
  add column if not exists icon text not null default 'heart';

-- Eliminar firma anterior de 2 parámetros para evitar ambigüedad en PostgreSQL
drop function if exists public.create_space(text, smallint);

-- Actualizar create_space para guardar color e ícono desde la creación
create or replace function public.create_space(
  p_name text,
  p_max_members smallint default 4,
  p_color text default 'coral',
  p_icon text default 'heart'
)
returns public.spaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  loop
    v_code := public.generate_invite_code();
    exit when not exists (select 1 from public.spaces where invite_code = v_code);
  end loop;

  insert into public.spaces (name, invite_code, max_members, color, icon, created_by)
  values (
    trim(p_name),
    v_code,
    least(greatest(p_max_members, 2), 4),
    coalesce(nullif(trim(p_color), ''), 'coral'),
    coalesce(nullif(trim(p_icon), ''), 'heart'),
    auth.uid()
  )
  returning * into v_space;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'owner');

  return v_space;
end;
$$;

-- Permitir que cualquier miembro personalice el color e ícono de un espacio existente
create or replace function public.update_space_appearance(
  p_space_id uuid,
  p_color text,
  p_icon text
)
returns public.spaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if not public.is_space_member(p_space_id) then
    raise exception 'No perteneces a este espacio';
  end if;

  update public.spaces
  set
    color = coalesce(nullif(trim(p_color), ''), color),
    icon = coalesce(nullif(trim(p_icon), ''), icon)
  where id = p_space_id
  returning * into v_space;

  return v_space;
end;
$$;
