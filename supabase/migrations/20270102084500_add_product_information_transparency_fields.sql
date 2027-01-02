alter table public.products
  add column if not exists manufacturer text,
  add column if not exists ingredients text,
  add column if not exists usage_instructions text,
  add column if not exists suitability_notes text,
  add column if not exists information_source text;

alter table public.products
  add constraint products_manufacturer_length_check check (manufacturer is null or char_length(manufacturer) <= 160),
  add constraint products_ingredients_length_check check (ingredients is null or char_length(ingredients) <= 4000),
  add constraint products_usage_instructions_length_check check (usage_instructions is null or char_length(usage_instructions) <= 3000),
  add constraint products_suitability_notes_length_check check (suitability_notes is null or char_length(suitability_notes) <= 3000),
  add constraint products_information_source_length_check check (information_source is null or char_length(information_source) <= 500);
