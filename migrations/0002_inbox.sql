ALTER TABLE shipsite_contact_messages ADD COLUMN path TEXT DEFAULT '/contact/';
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT;
UPDATE shipsite_contact_messages SET path='/contact/' WHERE path IS NULL;
UPDATE shipsite_contact_messages SET created_at=strftime('%Y-%m-%dT%H:%M:%SZ',created_at,'unixepoch') WHERE typeof(created_at)='integer';
UPDATE shipsite_contact_messages SET payload=json_object('name','','email',email,'message',message) WHERE payload IS NULL;
