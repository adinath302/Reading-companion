import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/lib/auth/config";

const auth = getAuth();

export const { GET, POST } = toNextJsHandler(auth);
