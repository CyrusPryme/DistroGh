-- Remove template columns that the importer never reads, so admins are not led to fill in data
-- that is silently discarded.
--
-- categories.description: public.categories has no description column (id, name, sort_order,
--   created_at, updated_at) and the categories writer only inserts the name.
-- vendor_documents.notes: the writer only updates the two FDA certificate dates on public.vendors;
--   there is no column for notes.
--
-- A user who still uploads an older template containing these headers is unaffected: parsing is
-- header-driven and unknown columns are ignored.
UPDATE public.migration_templates
SET optional_columns = '[]'::jsonb,
    updated_at = now()
WHERE entity_type = 'categories';

UPDATE public.migration_templates
SET optional_columns = '["fda_certificate_acquired_date","fda_certificate_expiry_date"]'::jsonb,
    updated_at = now()
WHERE entity_type = 'vendor_documents';
