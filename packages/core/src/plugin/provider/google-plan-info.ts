// Release models supported by the per-user endpoint, in Google's recommended order.
export const googlePlanModels: Record<string, string> = {
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "gemini-4-neon": "Gemini 4 Neon",
  "gemini-4-carbon": "Gemini 4 Carbon",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-flash-lite-latest": "Gemini Flash-Lite Latest",
}

// Google attributes traffic by a plain <harness>/<semver> User-Agent.
export function googlePlanUserAgent(version: string) {
  return `opencode/${/^\d+\.\d+\.\d+/.test(version) ? version : "0.0.0"}`
}
