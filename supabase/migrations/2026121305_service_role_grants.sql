-- Service role grants (ruling R10). New hosted Supabase projects did not grant the public schema's
-- tables, sequences and functions to service_role, so the generator, the loaders and the Edge
-- Functions (which use the secret key, i.e. service_role) failed with 42501. The local Supabase used
-- in CI grants them by default, which is why the tests did not catch it. service_role bypasses RLS by
-- design; these grants only let it reach the objects at all. Idempotent; the owner already ran exactly
-- these lines on the live project.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
