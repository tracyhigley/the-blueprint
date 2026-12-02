-- "This Month" page: the (up to) 3 projects picked as most important for one
-- month. Stored as {month: "YYYY-MM", ids: [...]}; a new month starts empty.
alter table settings
  add column if not exists month_picks jsonb;
