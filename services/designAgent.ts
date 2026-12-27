import type { Connect } from "vite";
import { cadFields, simFields } from "../src/viewer/lab/designFields.ts";

const fields = [...cadFields, ...simFields].map(([key, name, unit]) => key + " = " + name + " [" + unit + "]");
const instruction = `Translate one fictional jacket design request into JSON ONLY.
Shape {"patch":[{"field":"slingLimit","op":"set","value":400,"unit":"t"}],"assumptions":[]}.
Only include requested numeric changes, one per field. Use EXACT field keys and units below, including × for DAF and "" for levels.
${fields.join("\n")}
Use op "set" for absolute values, "increase" or "decrease" for changes BY an amount. For relative percentages use unit "%". Copy numbers literally, never calculate. If no unit is supplied assume the listed unit and say so in assumptions.
SPECIAL GOAL: If asked to keep sling utilization below, under, or less than a percentage, return {"patch":[{"field":"slingUtilization","op":"below","value":50,"unit":"%"}],"assumptions":[]} with the exact requested percentage. Never convert a target into an input edit. For total installed cost ranking with a sling threshold, return the same slingUtilization goal patch. Rates and stress limits are provided by the app. For requests to minimize BOTH jacket weight and cost while keeping stress within allowable limits, use this same slingUtilization goal patch. The application handles the two objectives, configured stress cap and top three ranking. Reject other extra conditions or multiple goals.
Reject incompatible units, ambiguity, negation, out-of-scope actions and incomplete requests with empty patch and a short clarification in assumptions. Never supply results or approval.`;

// Only same-origin local viewer requests. No arbitrary URLs, tool calls or project files.
export const designAgent: Connect.NextHandleFunction = async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  function fail(code: number, error: string) {
    res.statusCode = code;
    res.end(JSON.stringify({ error }));
  }
  const host = req.headers.host ?? "";
  if (req.method !== "POST" || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      req.headers.origin !== "http://" + host || req.headers["content-type"] !== "application/json")
    return fail(403, "Open Methorium on localhost.");
  let request: string;
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return fail(413, "Request too long.");
    }
    request = JSON.parse(body).request;
    if (typeof request !== "string" || !request.trim() || request.length > 600) throw Error();
  } catch { return fail(400, "Enter a short design change."); }
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  try {
    const reply = await fetch("http://127.0.0.1:8089/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]), redirect: "error",
      body: JSON.stringify({
        model: process.env.METHORIUM_MODEL || "Qwen4-35B-A3B-oQ4e-mtp",
        temperature: 0, max_tokens: 650, chat_template_kwargs: { enable_thinking: false },
        messages: [{role:"system",content:instruction},{role:"user",content:request}],
      }),
    });
    if (!reply.ok) throw Error();
    const content = (await reply.json()).choices[0].message.content.trim();
    res.end(JSON.stringify(JSON.parse(content.replace(/^\x60{3}(?:json)?\s*/i,"").replace(/\x60{3}$/, ""))));
  } catch { fail(502, "No usable answer from local oMLX on port 8089. Retry or edit the inputs directly."); }
};
