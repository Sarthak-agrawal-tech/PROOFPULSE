# AI provider

Claim decomposition uses Google's `@google/genai` SDK on the Express server, defaulting to `gemini-3.8-flash`. Set `GEMINI_API_KEY` in the ignored root `.env` file. The browser never receives the key.

The Gemini call only creates a neutral summary and splits a compound claim into checkable statements. It does not research sources or return a truth verdict. The API then searches each statement through Tavily when `TAVILY_API_KEY` is configured. Returned links are unreviewed research leads; the report does not treat them as verified evidence or as a verdict.

Google's pricing page currently lists Gemini 3.8 Flash standard text input/output as free of charge on the Free Tier, with limited model access. It also says Free Tier content may be used to improve Google products. Do not send private or confidential material through the free tier. Check current access and terms in AI Studio before deployment.
