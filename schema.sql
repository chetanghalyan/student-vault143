-- Student Vault Full Auto-Setup Schema (safe to re-run)
create table if not exists public.students (
  id text primary key,
  full_name text not null,
  class_name text,
  section text,
  roll_no text,
  dob text,
  gender text,
  blood_group text,
  admission_no text,
  admission_date text,
  phone text,
  email text,
  aadhaar text,
  pan text,
  birth_cert_no text,
  domicile_no text,
  apaar_id text,
  address text,
  city text,
  state text,
  pincode text,
  prev_school text,
  father_name text,
  father_phone text,
  father_occupation text,
  father_dob text,
  father_aadhaar text,
  father_pan text,
  mother_name text,
  mother_phone text,
  mother_occupation text,
  mother_dob text,
  mother_aadhaar text,
  mother_pan text,
  guardian_name text,
  guardian_phone text,
  documents_count integer default 0,
  face_photo text,
  documents jsonb default '{}'::jsonb,
  notes text,
  payload jsonb not null,
  updated_at timestamptz default now()
);

-- Ensure all columns exist on previously created tables
alter table public.students add column if not exists section text;
alter table public.students add column if not exists roll_no text;
alter table public.students add column if not exists dob text;
alter table public.students add column if not exists gender text;
alter table public.students add column if not exists blood_group text;
alter table public.students add column if not exists admission_no text;
alter table public.students add column if not exists admission_date text;
alter table public.students add column if not exists phone text;
alter table public.students add column if not exists email text;
alter table public.students add column if not exists aadhaar text;
alter table public.students add column if not exists pan text;
alter table public.students add column if not exists birth_cert_no text;
alter table public.students add column if not exists domicile_no text;
alter table public.students add column if not exists apaar_id text;
alter table public.students add column if not exists address text;
alter table public.students add column if not exists city text;
alter table public.students add column if not exists state text;
alter table public.students add column if not exists pincode text;
alter table public.students add column if not exists prev_school text;
alter table public.students add column if not exists father_name text;
alter table public.students add column if not exists father_phone text;
alter table public.students add column if not exists father_occupation text;
alter table public.students add column if not exists father_dob text;
alter table public.students add column if not exists father_aadhaar text;
alter table public.students add column if not exists father_pan text;
alter table public.students add column if not exists mother_name text;
alter table public.students add column if not exists mother_phone text;
alter table public.students add column if not exists mother_occupation text;
alter table public.students add column if not exists mother_dob text;
alter table public.students add column if not exists mother_aadhaar text;
alter table public.students add column if not exists mother_pan text;
alter table public.students add column if not exists guardian_name text;
alter table public.students add column if not exists guardian_phone text;
alter table public.students add column if not exists documents_count integer default 0;
alter table public.students add column if not exists face_photo text;
alter table public.students add column if not exists documents jsonb default '{}'::jsonb;
alter table public.students add column if not exists notes text;

create index if not exists idx_students_full_name on public.students (full_name);
create index if not exists idx_students_class_name on public.students (class_name);

alter table public.students enable row level security;

drop policy if exists "Allow vault access" on public.students;
create policy "Allow vault access"
  on public.students
  for all
  using (true)
  with check (true);

-- Staff Accounts (Principal & Class Incharges)
create table if not exists public.staff_accounts (
  id text primary key,
  role text not null,
  name text not null,
  username text not null,
  pin_hash text not null,
  class_name text,
  section text,
  updated_at timestamptz default now()
);

-- Daily Attendance Records
create table if not exists public.attendance_records (
  id text primary key,
  att_date text not null,
  records jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);
