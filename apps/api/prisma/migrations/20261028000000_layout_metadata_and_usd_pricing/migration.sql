-- Migration: 20261028000000_layout_metadata_and_usd_pricing
--
-- 1. Add missing metadata columns to Layout table:
--    category, description, coverFile (added in schema commits b99d479 and f187bcf)
--
-- 2. Update default constraints for Material.surcharge and ProductionSetting.premiumFee
--    to single-currency USD worldwide: '{"US":{"amount":0,"currency":"USD"}}'
--
-- 3. Add an index on Layout(category) for efficient grouping and filtering
--
-- SAFETY & COMPATIBILITY:
--   - Safe for both fresh databases and upgrading existing databases.
--   - Uses IF NOT EXISTS / idempotent ALTER statements.
--   - Non-destructive: no existing customer orders, designs, or payments are modified.

-- AlterTable Layout: Add category, description, coverFile
ALTER TABLE "Layout" ADD COLUMN IF NOT EXISTS "category" TEXT;
ALTER TABLE "Layout" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "Layout" ADD COLUMN IF NOT EXISTS "coverFile" TEXT;

-- CreateIndex: Index on Layout(category)
CREATE INDEX IF NOT EXISTS "Layout_category_idx" ON "Layout"("category");

-- AlterTable Material: Update default surcharge to USD
ALTER TABLE "Material" ALTER COLUMN "surcharge" SET DEFAULT '{"US":{"amount":0,"currency":"USD"}}'::jsonb;

-- AlterTable ProductionSetting: Update default premiumFee to USD
ALTER TABLE "ProductionSetting" ALTER COLUMN "premiumFee" SET DEFAULT '{"US":{"amount":0,"currency":"USD"}}'::jsonb;
