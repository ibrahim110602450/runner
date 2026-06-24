
CREATE TABLE public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address text NOT NULL,
  coins_earned integer NOT NULL DEFAULT 0,
  distance_meters integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_sessions_wallet_idx ON public.game_sessions(wallet_address);
GRANT SELECT ON public.game_sessions TO anon, authenticated;
GRANT ALL ON public.game_sessions TO service_role;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read game sessions" ON public.game_sessions FOR SELECT USING (true);

CREATE TABLE public.player_coins (
  wallet_address text PRIMARY KEY,
  total_coins integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.player_coins TO anon, authenticated;
GRANT ALL ON public.player_coins TO service_role;
ALTER TABLE public.player_coins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read player coins" ON public.player_coins FOR SELECT USING (true);

CREATE TABLE public.sell_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address text NOT NULL,
  coins_amount integer NOT NULL,
  estimated_sol numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sell_requests_wallet_idx ON public.sell_requests(wallet_address);
CREATE INDEX sell_requests_status_idx ON public.sell_requests(status);
GRANT SELECT ON public.sell_requests TO anon, authenticated;
GRANT ALL ON public.sell_requests TO service_role;
ALTER TABLE public.sell_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read sell requests" ON public.sell_requests FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER sell_requests_touch BEFORE UPDATE ON public.sell_requests
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER player_coins_touch BEFORE UPDATE ON public.player_coins
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Atomic balance ops
CREATE OR REPLACE FUNCTION public.add_player_coins(p_wallet text, p_amount integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_total integer;
BEGIN
  INSERT INTO public.player_coins(wallet_address, total_coins)
  VALUES (p_wallet, GREATEST(p_amount,0))
  ON CONFLICT (wallet_address) DO UPDATE
    SET total_coins = public.player_coins.total_coins + p_amount,
        updated_at = now()
  RETURNING total_coins INTO new_total;
  RETURN new_total;
END; $$;

CREATE OR REPLACE FUNCTION public.deduct_player_coins(p_wallet text, p_amount integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_total integer;
BEGIN
  UPDATE public.player_coins
    SET total_coins = total_coins - p_amount, updated_at = now()
    WHERE wallet_address = p_wallet AND total_coins >= p_amount
    RETURNING total_coins INTO new_total;
  IF new_total IS NULL THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;
  RETURN new_total;
END; $$;
