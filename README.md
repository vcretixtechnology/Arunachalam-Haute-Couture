# Arunachalam Haute Couture

GitHub Pages serves docs/ from main. The source templates live in public/. Run python build.py to regenerate docs after frontend edits. Only docs is published as the website. The production catalog is managed at /Arunachalam-Haute-Couture/admin/ and persists in Supabase. docs/catalog.json is a fallback snapshot, separate from production changes.

The Supabase studio Edge Function serves the public catalog and handles submissions and admin requests. Its own session checks protect private routes. Deploy with verify_jwt disabled at the gateway. Production uses the existing Supabase project. Do not rerun the migration against a configured database. Reference images are private with 15-minute signed links. Storefront media is public. Keep all passwords, customer records and privileged keys out of Git.

For an isolated preview after cloning, install Python and Pillow, copy docs/images into public/images, then run python -B preview.py. Local edits do not sync to production.
