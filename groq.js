const Groq = require('groq-sdk');

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

async function extractUtbkInfo(base64Image) {
    try {
        const response = await groq.chat.completions.create({
            model: "meta-llama/llama-4-scout-17b-16e-instruct",
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: "Extract UTBK registration info from this Indonesian exam card. Return ONLY a JSON object with these keys: gedung, sesi, tanggal, ruang.\n- 'gedung': Extract the specific building name from 'LOKASI' (e.g., 'Gedung Dekanat FT Lt. 1').\n- 'sesi': Extract the time range from 'JAM' (e.g., '06:45 - 10:30 WIB').\n- 'tanggal': Extract the date from 'TANGGAL' (e.g., '22-04-2026').\n- 'ruang': Extract the room name from 'RUANG' (e.g., 'Labor Komputer Elektronika 4').\nIf a field is not found, use null. Response must be valid JSON."
                        },
                        {
                            type: "image_url",
                            image_url: {
                                url: `data:image/jpeg;base64,${base64Image}`,
                            },
                        },
                    ],
                },
            ],
            response_format: { type: "json_object" }
        });

        return JSON.parse(response.choices[0].message.content);
    } catch (error) {
        console.error('Error extracting info from image:', error);
        return null;
    }
}

module.exports = { extractUtbkInfo };
