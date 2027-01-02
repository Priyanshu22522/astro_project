-- Migration 006: Expand users.language CHECK constraint to support all 10 Indian languages + English & Sanskrit
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE users
  ADD CONSTRAINT users_language_check
  CHECK (language IN ('en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa'));
