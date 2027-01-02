-- Migration 007: Add Punjabi ('pa') to users.language CHECK constraint
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE users
  ADD CONSTRAINT users_language_check
  CHECK (language IN ('en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa'));
