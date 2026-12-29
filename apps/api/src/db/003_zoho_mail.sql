CREATE TABLE IF NOT EXISTS zoho_mail_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox_email TEXT NOT NULL UNIQUE,
  account_id TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'in',
  refresh_token TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  aliases TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
