import { createMiddleware, registerGlobalMiddleware } from "@tanstack/react-start";

import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    console.error(error);
    throw error;
  }
});

registerGlobalMiddleware({
  middleware: [attachSupabaseAuth, errorMiddleware],
});
