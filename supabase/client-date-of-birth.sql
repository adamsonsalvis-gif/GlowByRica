-- Run once in the Supabase SQL Editor (after clients.sql).
-- Date of birth on client profiles, so the admin page can show each client's age.
-- Safe to run twice. Existing clients simply have it empty until it is filled in.

alter table clients add column if not exists date_of_birth date;
