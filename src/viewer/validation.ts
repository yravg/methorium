import { z } from "zod";

// Run before importing any viewer schemas. A caught dynamic-code probe still
// violates the private host's script policy. Use Zod's interpreted path instead.
z.config({ jitless: true });
