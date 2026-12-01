-- Meritve kakovosti posnetka odseka (izmerjene v brskalniku po filtru 80 Hz).
alter table public.recording_takes
  add column if not exists noise_db numeric(6, 2),
  add column if not exists speech_db numeric(6, 2),
  add column if not exists snr_db numeric(6, 2);
