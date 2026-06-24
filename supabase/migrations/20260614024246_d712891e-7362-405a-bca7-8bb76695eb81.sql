
REVOKE ALL ON FUNCTION public.add_player_coins(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.deduct_player_coins(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_player_coins(text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.deduct_player_coins(text, integer) TO service_role;
