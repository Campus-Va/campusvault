export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const { text, task, level = 4, count = 10, type = "Mixed questions" } = req.body || {};
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "AI service is not configured yet. Add OPENAI_API_KEY in your Vercel project environment variables." });
  if (typeof text !== "string" || text.trim().length < 30) return res.status(400).json({ error: "Please provide at least 30 characters of lecture notes." });
  if (text.length > 30000) return res.status(413).json({ error: "Please shorten the text to 30,000 characters or fewer." });
  const prompt = task === "questions"
    ? `Act as an experienced College of Education lecturer in Ghana. Based ONLY on the supplied notes, create ${count} ${type.toLowerCase()} at Bloom's Level ${level}. For Level 4, emphasize application, analysis, authentic classroom scenarios, interpretation, decision-making and justification rather than simple recall. Include a balanced range of difficulty. Number every question. Provide a separate answer key with clear explanations and indicate which concept from the notes each answer tests. Do not invent facts absent from the notes.`
    : `Act as a patient College of Education tutor in Ghana. Simplify the supplied lecture notes for a student. Use clear everyday English while preserving correct academic meaning. Organize the response into: 1) simple overview, 2) topic-by-topic explanation, 3) important terms and definitions, 4) practical examples from teaching and classroom life where relevant, 5) key points to remember, and 6) five self-check questions with brief answers. Do not add unsupported facts.`;
  try {
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [{ role: "system", content: "You are a careful, supportive academic study assistant. Never claim generated questions are official examination questions." }, { role: "user", content: `${prompt}\n\nLECTURE NOTES:\n${text}`}],
        temperature: 0.4
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(502).json({ error: data.error?.message || "The AI provider returned an error." });
    return res.status(200).json({ output: data.choices?.[0]?.message?.content || "No output was returned." });
  } catch {
    return res.status(500).json({ error: "Could not connect to the AI service. Please try again." });
  }
}