-- Today page "Today's Project Focus": the one project chosen as today's
-- focus, stored as {date: "YYYY-MM-DD", id: "<project id>"}. A pick from an
-- earlier day reads as empty, so each day starts fresh.
alter table settings
  add column if not exists project_focus jsonb;
