BEGIN;
SET LOCAL search_path TO akiba, pg_catalog;
-- Listing store
-- Classification can change after a sale. Keep the original delivery rules.
ALTER TABLE ak_listings ADD COLUMN store_key text REFERENCES categories(path) ON DELETE RESTRICT;
UPDATE ak_listings SET store_key=(
  SELECT c.path FROM categories c JOIN details d ON d.product=ak_listings.product
  WHERE c.parent_path IS NULL AND (d.category=c.path OR d.category LIKE c.path || '/%')
) WHERE store_key IS NULL;
-- End listing store
COMMIT;
