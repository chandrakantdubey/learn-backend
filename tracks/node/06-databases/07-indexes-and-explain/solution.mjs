export const indexes = `
CREATE INDEX events_user_type_created ON events (user_id, type, created_at);
CREATE INDEX events_email_lower ON events (lower(actor_email));
`;
