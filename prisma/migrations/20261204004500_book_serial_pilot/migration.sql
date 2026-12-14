ALTER TABLE bc_book_serial.batch
  ADD COLUMN pilot boolean NOT NULL DEFAULT false,
  ADD COLUMN released_at timestamptz,
  ADD CONSTRAINT release_is_pilot CHECK (pilot OR released_at IS NULL);
ALTER TABLE bc_book_serial.code
  ADD COLUMN voided boolean NOT NULL DEFAULT false,
  ADD COLUMN claimed_by text,
  ADD COLUMN claimed_at timestamptz,
  ADD COLUMN bonus_from timestamptz,
  ADD COLUMN bonus_until timestamptz,
  ADD CONSTRAINT claim_complete CHECK ((claimed_at IS NULL) = (claimed_by IS NULL) AND (NOT voided OR claimed_by IS NULL)),
  ADD CONSTRAINT bonus_complete CHECK ((bonus_from IS NULL AND bonus_until IS NULL) OR
    (bonus_from IS NOT NULL AND bonus_until IS NOT NULL AND bonus_from < bonus_until AND claimed_by IS NOT NULL));
CREATE INDEX serial_pilot_own_idx ON bc_book_serial.code (claimed_by, claimed_at DESC) WHERE claimed_by IS NOT NULL;
CREATE TABLE bc_book_serial.pilot_account_lock (account_id text PRIMARY KEY);
ALTER TABLE bc_book_serial.pilot_account_lock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bc_book_serial.pilot_account_lock FROM PUBLIC;
