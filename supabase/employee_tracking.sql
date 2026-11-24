-- ============================================================
-- Employee tracking: record who submitted each production row.
-- Run this once in the Supabase SQL Editor.
--
-- How the value is filled:
--   * The app now requires a Supabase Auth login.
--   * Each insert runs with the employee's JWT attached, so the
--     column default reads the name from the JWT claims.
--   * Preferred claim: user_metadata.display_name
--   * Fallbacks: user_metadata.full_name, user_metadata.name, email
--
-- Set the employee name when creating the user in
-- Authentication -> Users -> Add user -> User Metadata:
--   { "display_name": "Juliet Nesperos" }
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
      'alter table public.%I add column if not exists submitted_by text',
      target_table
    );

    execute format(
      'alter table public.%I alter column submitted_by set default coalesce(auth.jwt() -> ''user_metadata'' ->> ''display_name'', auth.jwt() -> ''user_metadata'' ->> ''full_name'', auth.jwt() -> ''user_metadata'' ->> ''name'', auth.jwt() ->> ''email'')',
      target_table
    );

    execute format(
      'comment on column public.%I.submitted_by is ''Employee name captured from the signed-in Supabase Auth user at insert time''',
      target_table
    );

    -- Repair rows that were already saved with the email address instead of the name.
    execute format(
      'update public.%I t set submitted_by = u.raw_user_meta_data ->> ''display_name'' from auth.users u where t.submitted_by = u.email and u.raw_user_meta_data ->> ''display_name'' is not null',
      target_table
    );
  end loop;
end $$;

-- Rows saved before this change with no user stay NULL (submitter unknown).
-- Rows that were saved with the email address are repaired to display_name above.
-- New rows are filled automatically.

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
