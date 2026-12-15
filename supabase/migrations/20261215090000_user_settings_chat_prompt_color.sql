-- Migration: user_settings.chat_prompt_color: Settings → Chat, the fill of the user's own
-- prompts in the chat view, one of the theme's colours:
--
--   chat_prompt_color  'accent' | 'blue' | 'purple' | 'green' | 'orange' | 'teal' | 'cyan' | 'red'
--
-- NULL = never chosen; the app reads it as 'accent' (DEFAULT_CHAT_PROMPT_COLOR in
-- desktop/src/types.ts), the colour of the composer's send button.

alter table public.user_settings
  add column if not exists chat_prompt_color text;

comment on column public.user_settings.chat_prompt_color is
  'Fill of the user''s prompts in the chat view: accent, blue, purple, green, orange, teal, cyan or red. NULL = never chosen; the app defaults to accent.';

-- Constrained like session_sleep_minutes, for the same reason: CHAT_PROMPT_COLORS in
-- desktop/src/types.ts is the list, and a value outside it is a bug, not a choice.
alter table public.user_settings drop constraint if exists user_settings_chat_prompt_color_check;
alter table public.user_settings add constraint user_settings_chat_prompt_color_check
  check (chat_prompt_color is null or chat_prompt_color in ('accent', 'blue', 'purple', 'green', 'orange', 'teal', 'cyan', 'red'));
