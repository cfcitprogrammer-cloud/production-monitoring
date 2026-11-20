-- ============================================================
-- Employee tracking: record who submitted each production row.
-- Run this once in the Supabase SQL Editor.
--
-- How the value is filled:
--   * The app now requires a Supabase Auth login.
--   * Each insert runs with the employee's JWT attached, so the
--     column default reads the name from the JWT claims.
--   * Preferred claim: user_metadata.full_name
--   * Fallback claim: email
--
-- Set the employee name when creating the user in
-- Authentication -> Users -> Add user -> User Metadata:
--   { "full_name": "Juan Dela Cruz" }
-- ============================================================

do $$
declare
  target_table text;
  submission_tables text[] := array[
    -- headers / overviews
    'bh_overview',
    'sf_overview',
    'canton_overview',
    -- bihon stages
    'bh_cooking',
    'bh_packing',
    'bh_fg',
    -- snackfood stages
    'sf_blending',
    'sf_premix',
    'sf_mix',
    'sf_frying',
    'sf_flavoring',
    'sf_piece',
    'sf_fg',
    -- canton stages
    'catmon_mixing',
    'catmon_frying_drying',
    'catmon_packing',
    'catmon_fg',
    -- kingsforth stages
    'kf_packing',
    'kf_fg',
    'kf_seasoning',
    'kf_he_packing',
    'kf_he_fg',
    'kf_canton_packing',
    'kf_canton_fg',
    'kf_sf_packing',
    'kf_sf_fg'
  ];
begin
  foreach target_table in array submission_tables loop
    execute format(
      'alter table public.%I add column if not exists submitted_by text default coalesce(auth.jwt() -> ''user_metadata'' ->> ''full_name'', auth.jwt() ->> ''email'')',
      target_table
    );

    execute format(
      'comment on column public.%I.submitted_by is ''Employee name captured from the signed-in Supabase Auth user at insert time''',
      target_table
    );
  end loop;
end $$;

-- Existing rows stay NULL because the original submitter is unknown.
-- New rows will be filled automatically.

-- ============================================================
-- OPTIONAL: only if Row Level Security is enabled on these tables.
-- Signed-in employees use the "authenticated" role, so make sure
-- that role is allowed to read and insert. Uncomment to apply.
-- ============================================================
-- do $$
-- declare
--   target_table text;
--   submission_tables text[] := array[
--     'bh_overview', 'sf_overview', 'canton_overview',
--     'bh_cooking', 'bh_packing', 'bh_fg',
--     'sf_blending', 'sf_premix', 'sf_mix', 'sf_frying',
--     'sf_flavoring', 'sf_piece', 'sf_fg',
--     'catmon_mixing', 'catmon_frying_drying', 'catmon_packing', 'catmon_fg',
--     'kf_packing', 'kf_fg', 'kf_seasoning',
--     'kf_he_packing', 'kf_he_fg',
--     'kf_canton_packing', 'kf_canton_fg',
--     'kf_sf_packing', 'kf_sf_fg'
--   ];
-- begin
--   foreach target_table in array submission_tables loop
--     execute format('drop policy if exists "employees can read" on public.%I', target_table);
--     execute format('create policy "employees can read" on public.%I for select to authenticated using (true)', target_table);
--     execute format('drop policy if exists "employees can insert" on public.%I', target_table);
--     execute format('create policy "employees can insert" on public.%I for insert to authenticated with check (true)', target_table);
--   end loop;
-- end $$;
