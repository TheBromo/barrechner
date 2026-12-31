-- Orders paid with TWINT. They have by_card = false, so the version that runs during the build still works.
alter table sales add column by_twint boolean not null default false check (not (by_card and by_twint));
