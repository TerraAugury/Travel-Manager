-- Three made-up trips to look around in, for the first admin: `npm run seed:demo`, on this computer only.
-- The dates count from today. Running it again puts these three back as they were; other trips stay.
DELETE FROM trips WHERE id IN ('de300000-0000-4000-8000-000000000001', 'de300000-0000-4000-8000-000000000002', 'de300000-0000-4000-8000-000000000003');

-- Also what a merge has moved into another trip.
DELETE FROM flight_records WHERE id LIKE 'de300000-%';
DELETE FROM train_records WHERE id LIKE 'de300000-%';
DELETE FROM hotel_records WHERE id LIKE 'de300000-%';

INSERT INTO trips (id, owner_user_id, name)
WITH demo (id, name) AS (VALUES
  ('de300000-0000-4000-8000-000000000001', 'Long weekend in Zurich'),
  ('de300000-0000-4000-8000-000000000002', 'By train to Paris'),
  ('de300000-0000-4000-8000-000000000003', 'A week in Palma'))
SELECT demo.id, admin.id, demo.name FROM demo JOIN (SELECT id FROM users WHERE role = 'admin' ORDER BY created_at, id LIMIT 1) admin;

INSERT OR IGNORE INTO passengers (id, name)
SELECT person.id, person.name FROM (
  SELECT 'de300000-0000-4000-8000-0000000000a1' AS id, 'Anna' AS name
  UNION ALL SELECT 'de300000-0000-4000-8000-0000000000a2', 'Ben'
  UNION ALL SELECT 'de300000-0000-4000-8000-0000000000a3', 'Clara'
) person WHERE EXISTS (SELECT 1 FROM trips WHERE id = 'de300000-0000-4000-8000-000000000001');

-- day: counted from today
INSERT INTO flight_records (id, trip_id, created_by_user_id, flight_number, airline, pnr, departure_airport_code, departure_airport_name, departure_timezone, departure_scheduled_local, arrival_airport_code, arrival_airport_name, arrival_timezone, arrival_scheduled_local)
WITH demo (id, trip, day, number, airline, pnr, from_code, from_name, from_zone, leaves, to_code, to_name, to_zone, arrives) AS (VALUES
  ('de300000-0000-4000-8000-0000000000f1', 1, '+10 days', 'LX 1071', 'Swiss', 'DEMO11', 'FRA', 'Frankfurt', 'Europe/Berlin', '09:10', 'ZRH', 'Zurich', 'Europe/Zurich', '10:05'),
  ('de300000-0000-4000-8000-0000000000f2', 1, '+10 days', 'LX 1055', 'Swiss', 'DEMO22', 'HAM', 'Hamburg', 'Europe/Berlin', '11:20', 'ZRH', 'Zurich', 'Europe/Zurich', '12:50'),
  ('de300000-0000-4000-8000-0000000000f3', 1, '+13 days', 'LX 1056', 'Swiss', 'DEMO22', 'ZRH', 'Zurich', 'Europe/Zurich', '17:00', 'HAM', 'Hamburg', 'Europe/Berlin', '18:30'),
  ('de300000-0000-4000-8000-0000000000f4', 1, '+14 days', 'LX 1076', 'Swiss', 'DEMO11', 'ZRH', 'Zurich', 'Europe/Zurich', '18:15', 'FRA', 'Frankfurt', 'Europe/Berlin', '19:20'),
  ('de300000-0000-4000-8000-0000000000f5', 3, '-60 days', 'LH 1158', 'Lufthansa', 'DEMO33', 'FRA', 'Frankfurt', 'Europe/Berlin', '08:30', 'PMI', 'Palma de Mallorca', 'Europe/Madrid', '10:50'),
  ('de300000-0000-4000-8000-0000000000f6', 3, '-53 days', 'LH 1159', 'Lufthansa', 'DEMO33', 'PMI', 'Palma de Mallorca', 'Europe/Madrid', '11:45', 'FRA', 'Frankfurt', 'Europe/Berlin', '14:05'))
SELECT demo.id, t.id, t.owner_user_id, number, airline, pnr, from_code, from_name, from_zone, date('now', day) || 'T' || leaves, to_code, to_name, to_zone, date('now', day) || 'T' || arrives
FROM demo JOIN trips t ON t.id = 'de300000-0000-4000-8000-00000000000' || demo.trip;

INSERT INTO train_records (id, trip_id, created_by_user_id, train_number, operator, booking_reference, departure_station_name, departure_country, departure_latitude, departure_longitude, departure_timezone, departure_scheduled_local, arrival_station_name, arrival_country, arrival_latitude, arrival_longitude, arrival_timezone, arrival_scheduled_local)
WITH demo (id, day, number, from_name, from_country, from_lat, from_lon, from_zone, leaves, to_name, to_country, to_lat, to_lon, to_zone, arrives) AS (VALUES
  ('de300000-0000-4000-8000-0000000000b1', '+40 days', 'ICE 9554', 'Frankfurt (Main) Hbf', 'DE', 50.107, 8.663, 'Europe/Berlin', '12:56', 'Paris Est', 'FR', 48.877, 2.359, 'Europe/Paris', '16:50'),
  ('de300000-0000-4000-8000-0000000000b2', '+43 days', 'ICE 9553', 'Paris Est', 'FR', 48.877, 2.359, 'Europe/Paris', '13:06', 'Frankfurt (Main) Hbf', 'DE', 50.107, 8.663, 'Europe/Berlin', '17:01'))
SELECT demo.id, t.id, t.owner_user_id, number, 'DB', 'DEMO44', from_name, from_country, from_lat, from_lon, from_zone, date('now', day) || 'T' || leaves, to_name, to_country, to_lat, to_lon, to_zone, date('now', day) || 'T' || arrives
FROM demo JOIN trips t ON t.id = 'de300000-0000-4000-8000-000000000002';

-- Paris lacks a hotel for the last night, so that the app has something to point out.
INSERT INTO hotel_records (id, trip_id, created_by_user_id, hotel_name, confirmation_id, check_in_date, check_out_date, pax_count, payment_type)
WITH demo (id, trip, name, code, arrive, leave, guests, payment) AS (VALUES
  ('de300000-0000-4000-8000-0000000000c1', 1, 'Hotel Limmat', 'DEMO-H1', '+10 days', '+14 days', 2, 'prepaid'),
  ('de300000-0000-4000-8000-0000000000c2', 1, 'Pension Alpenblick', 'DEMO-H2', '+10 days', '+13 days', 1, 'pay_at_hotel'),
  ('de300000-0000-4000-8000-0000000000c3', 2, 'Hotel du Canal', 'DEMO-H3', '+40 days', '+42 days', 2, 'pay_at_hotel'),
  ('de300000-0000-4000-8000-0000000000c4', 3, 'Casa del Mar', 'DEMO-H4', '-60 days', '-53 days', 3, 'prepaid'))
SELECT demo.id, t.id, t.owner_user_id, demo.name, code, date('now', arrive), date('now', leave), guests, payment
FROM demo JOIN trips t ON t.id = 'de300000-0000-4000-8000-00000000000' || demo.trip;

-- Who is on what. Anna and Ben go everywhere together; Clara has her own flights to Zurich, and is not in Paris.
INSERT INTO flight_passengers (flight_record_id, passenger_id)
SELECT f.id, p.id FROM flight_records f JOIN passengers p ON p.name COLLATE NOCASE IN ('Anna', 'Ben', 'Clara')
WHERE f.id LIKE 'de300000-%' AND (f.pnr = 'DEMO33' OR (f.pnr = 'DEMO22') = (p.name = 'Clara' COLLATE NOCASE));

INSERT INTO train_passengers (train_record_id, passenger_id)
SELECT r.id, p.id FROM train_records r JOIN passengers p ON p.name COLLATE NOCASE IN ('Anna', 'Ben') WHERE r.id LIKE 'de300000-%';

INSERT INTO hotel_passengers (hotel_record_id, passenger_id)
SELECT h.id, p.id FROM hotel_records h JOIN passengers p ON p.name COLLATE NOCASE IN ('Anna', 'Ben', 'Clara')
WHERE h.id LIKE 'de300000-%' AND (h.confirmation_id = 'DEMO-H4' OR (h.confirmation_id = 'DEMO-H2') = (p.name = 'Clara' COLLATE NOCASE));

INSERT INTO trip_passengers (trip_id, passenger_id)
SELECT f.trip_id, l.passenger_id FROM flight_records f JOIN flight_passengers l ON l.flight_record_id = f.id WHERE f.id LIKE 'de300000-%'
UNION SELECT r.trip_id, l.passenger_id FROM train_records r JOIN train_passengers l ON l.train_record_id = r.id WHERE r.id LIKE 'de300000-%';

SELECT CASE COUNT(*) WHEN 3 THEN 'Added three demo trips. Reload the app.' ELSE 'Nothing added: make your user first, see README.md.' END AS demo
FROM trips WHERE id LIKE 'de300000-%';
