import { PLATFORMS } from './catalog.ts';
import { blobToDataURL, preparePhoto } from './images.ts';

export interface ScannedGame {
  title: string;
  platform: string | null;
}

const PROMPT = `This photo shows physical video games: front covers, or the spines of games on a shelf.
List every game you can read, once per physical copy, left to right and top to bottom.
Use the official English title, without platform names, publisher names or age ratings.
Read the platform from the case itself; use null if it is not visible. Skip anything you cannot read.`;

export const scanPhoto = async (photo: Blob, apiKey: string, model: string): Promise<ScannedGame[]> => {
  const data = (await blobToDataURL(await preparePhoto(photo))).split(',')[1];
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data } }, { text: PROMPT }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                platform: { type: 'STRING', enum: PLATFORMS.map((p) => p.label), nullable: true },
              },
              required: ['title'],
            },
          },
        },
      }),
    },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? `Gemini answered ${response.status}`);

  const parts: Array<{ text?: string; thought?: boolean }> = body?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!text) throw new Error('Gemini returned an empty answer');
  const games: Array<{ title?: unknown; platform?: unknown }> = JSON.parse(text);
  return games
    .filter((g) => typeof g.title === 'string' && g.title.trim() !== '')
    .map((g) => ({
      title: String(g.title).trim(),
      platform: PLATFORMS.find((p) => p.label === g.platform)?.id ?? null,
    }));
};
