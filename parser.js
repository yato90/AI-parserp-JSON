import fs from "fs/promises";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();
// настройки из .env
const MODEL = process.env.MODEL || "gpt-4.1-mini";
const BASE_URL = process.env.BASE_URL || "https://api.openai.com/v1";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: BASE_URL
});

const MAX_RETRIES = 3;

async function readInput(path) {
  return fs.readFile(path, "utf8");
}

function validateSchema(data) {
  if (!Array.isArray(data)) return false;

  for (const item of data) {
    if (
      typeof item.name !== "string" ||
      typeof item.quantity !== "string" ||
      typeof item.price !== "string"
    ) {
      return false;
    }
  }

  return true;
}

async function callAI(text) {
    const prompt = `
        Преобразуй текст в JSON.
        Каждый элемент должен иметь:
        name
        quantity
        price

        Правила:
        если количество неизвестно → "unknown"
        если цена неизвестна → "unknown"
        Ответ только JSON массив объектов.

        Верни ТОЛЬКО JSON.
        Не используй markdown.
        Не добавляй \`\`\`json.

        Текст:
        ${text}
    `;

  const response = await client.chat.completions.create({
    model: MODEL,
    temperature: 0,
    max_tokens: 500,
    messages: [
      { role: "user", content: prompt }
    ]
  });

  return response.choices[0].message.content;
}

// повторяем запрос если JSON невалидный
async function parseWithRetry(text) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const aiResponse = await callAI(text);
      const parsed = JSON.parse(aiResponse);

      if (!validateSchema(parsed)) {
        throw new Error("Invalid schema");
      }

      return parsed;
    } catch (err) {
      console.log(`Retry ${attempt}/${MAX_RETRIES}`);

      if (attempt === MAX_RETRIES) {
        throw err;
      }
    }
  }
}

async function main() {
  const inputFile = process.argv[2] || "input.txt";

  try {
    const text = await readInput(inputFile);
    const result = await parseWithRetry(text);

    await fs.writeFile(
      "output.json",
      JSON.stringify(result, null, 2)
    );

    console.log("✅ Parsing completed → output.json");
  } catch (err) {
    console.error("❌ Error:", err.message);
  }
}

main();